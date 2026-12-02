"""Tests for Agent #3's bounded E09 editor interface (no installs or publishing)."""
import importlib.util
import json
from pathlib import Path
import sys
import shutil
import subprocess
import tempfile
import unittest
from unittest import mock

TOOLS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLS))
spec = importlib.util.spec_from_file_location('editor_agent', TOOLS / 'editor_agent.py')
editor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(editor)


class EditorAgentTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.project = Path(self.temp.name) / 'job'

    def test_doctor_never_installs_or_claims_live(self):
        d = editor.tool_status(self.project)
        self.assertEqual(d['video_editor_agent'], 'IMPERION_AGENT_3_E09')
        self.assertFalse(d['published'])
        self.assertFalse(d['installed_by_this_command'])
        self.assertIn('ffmpeg', d['tools'])
        self.assertIn('remotion', d['tools'])
        self.assertIn('whisper', d['tools'])
        self.assertIn('yt-dlp', d['tools'])
        self.assertIn('hyperframes', d['tools'])
        self.assertFalse(d['tools']['hyperframes']['detected'])
        self.assertIn('piratex-mcp', d['tools'])

    def test_init_style_preserved(self):
        first = editor.init_project(self.project)
        self.assertTrue(first['style_created'])
        self.assertTrue((self.project / 'public').is_dir())
        self.assertTrue((self.project / 'out').is_dir())
        style = self.project / 'style.md'
        style.write_text('Keep a hard documentary style\n', encoding='utf-8')
        second = editor.init_project(self.project)
        self.assertFalse(second['style_created'])
        self.assertEqual(style.read_text(encoding='utf-8'), 'Keep a hard documentary style\n')

    def test_source_must_be_inside_public_folder(self):
        editor.init_project(self.project)
        source = self.project / 'public' / 'owned.mp4'
        source.write_bytes(b'locally supplied')
        self.assertEqual(editor.assert_source_in_project(source, self.project), source)
        outside = Path(self.temp.name) / 'outside.mp4'
        outside.write_bytes(b'unapproved outside video')
        with self.assertRaisesRegex(ValueError, 'inside project/public'):
            editor.assert_source_in_project(outside, self.project)
    def test_source_symlink_escape_blocks(self):
        editor.init_project(self.project)
        outside = Path(self.temp.name) / 'outside.mp4'
        outside.write_bytes(b'unapproved outside video')
        symlink = self.project / 'public' / 'escape.mp4'
        try:
            symlink.symlink_to(outside)
        except OSError as exc:
            if sys.platform == 'win32' and getattr(exc, 'winerror', None) == 1314:
                self.skipTest('Windows account lacks symbolic-link creation privilege; direct outside-path test is independent')
            raise
        with self.assertRaisesRegex(ValueError, 'inside project/public'):
            editor.assert_source_in_project(symlink, self.project)

    def make_plan(self):
        p = self.project / 'out' / 'plans' / 'cut_proposals.json'
        p.parent.mkdir(parents=True)
        payload = {'schema': 'imperion.video_factory.v1', 'source': '/authorized/source.mp4',
                   'source_sha256': 'a' * 64, 'source_info': {'duration': 30.0},
                   'entity': 'OSVC', 'clips': [
                       {'start': 0.0, 'duration': 8.0, 'hook': 'First', 'title': 'A',
                        'caption': 'Intro', 'subtitles': [{'start': 2.1, 'end': 3.0, 'text': 'Speech'}]},
                       {'start': 10.0, 'duration': 6.0, 'hook': 'Second', 'title': 'B',
                        'caption': 'Payoff', 'subtitles': []}
                   ], 'video_published': False, 'editorial_approved': False}
        p.write_text(json.dumps(payload), encoding='utf-8')
        return p

    def test_revise_remove_and_change_preserves_source_and_resets_captions(self):
        path = self.make_plan()
        before = path.read_bytes()
        decisions = self.project / 'decisions.json'
        decisions.write_text(json.dumps({'decisions': [
            {'clip': 1, 'action': 'change', 'start': 1, 'duration': 7, 'hook': 'Outcome first'},
            {'clip': 2, 'action': 'remove'}
        ]}), encoding='utf-8')
        revised = self.project / 'out' / 'plans' / 'revised.json'
        result = editor.revise_plan(path, decisions, revised)
        self.assertEqual(result['clips_remaining'], 1)
        self.assertEqual(before, path.read_bytes())
        data = json.loads(revised.read_text(encoding='utf-8'))
        self.assertEqual(data['clips'][0]['hook'], 'Outcome first')
        self.assertEqual(data['clips'][0]['subtitles'], [])
        self.assertTrue(data['clips'][0]['subtitle_retranscription_required'])
        self.assertFalse(data['editorial_approved'])
        self.assertFalse(data['video_published'])
        with self.assertRaises(FileExistsError):
            editor.revise_plan(path, decisions, revised)

    def test_revise_rejects_bad_and_duplicate_decisions(self):
        path = self.make_plan()
        decisions = self.project / 'decisions.json'
        output = self.project / 'out' / 'edited.json'
        bad = [
            [{'clip': 1, 'action': 'remove'}, {'clip': 1, 'action': 'remove'}],
            [{'clip': 1, 'action': 'change', 'start': 31}],
            [{'clip': 1, 'action': 'change', 'duration': 1}],
            [{'clip': 1, 'action': 'change', 'command': 'curl example.com'}],
            [{'clip': 1, 'action': 'remove'}, {'clip': 2, 'action': 'remove'}],
            [{'clip': 1, 'action': 'keep', 'hook': 'secret'}]
        ]
        for row in bad:
            decisions.write_text(json.dumps({'decisions': row}), encoding='utf-8')
            with self.subTest(row=row), self.assertRaises(ValueError):
                editor.revise_plan(path, decisions, output)
            self.assertFalse(output.exists())

    def test_real_plan_uses_existing_factory_and_keeps_style_as_guide(self):
        editor.init_project(self.project)
        source = self.project / 'public' / 'take.mp4'
        source.write_bytes(b'test source (not rendered)')
        with mock.patch.object(editor.video_factory, 'sha256', return_value='c' * 64), \
             mock.patch.object(editor.video_factory, 'make_plan') as maker:
            def create_plan(src, out, *args):
                out.mkdir(parents=True)
                (out / 'editorial_handoff.md').write_text('Review original\n', encoding='utf-8')
                return {'status': 'CUT_PROPOSALS_NEED_REVIEW'}
            maker.side_effect = create_plan
            result = editor.plan_project(self.project, source, 'HEMA Training', 'OSVC', 'Use approved link')
        self.assertEqual(result['status'], 'CUT_PROPOSALS_NEED_REVIEW')
        self.assertFalse(result['style_applied_to_render'])
        handoff = next((self.project / 'out' / 'plans').rglob('editorial_handoff.md'))
        self.assertIn('style.md', handoff.read_text(encoding='utf-8'))

    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'), 'FFmpeg/ffprobe required')
    def test_real_init_plan_revise_render_with_caption_gate(self):
        editor.init_project(self.project)
        source = self.project / 'public' / 'synthetic.mp4'
        subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y',
                        '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=15:duration=6',
                        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=6',
                        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
                        '-shortest', str(source)], check=True, timeout=60)
        srt = self.project / 'source.srt'
        srt.write_text('1\n00:00:01,000 --> 00:00:02,300\nEarly source line\n\n'
                       '2\n00:00:02,300 --> 00:00:04,000\nLater source line\n', encoding='utf-8')
        original = Path(editor.plan_project(self.project, source, 'Synthetic QA', 'OSVC',
                           'Internal review only', srt, 1, 4)['plan'])
        before = original.read_bytes()
        clearance = self.project / 'clearance.json'
        clearance.write_text(json.dumps({'source_sha256': editor.video_factory.sha256(source),
                              'rights_status': 'owned', 'rights_basis': 'Original synthetic FFmpeg test only',
                              'people_consents_checked': True, 'music_rights_checked': True,
                              'contains_minors': False}), encoding='utf-8')
        decisions = self.project / 'decisions.json'
        decisions.write_text(json.dumps({'decisions': [{'clip': 1, 'action': 'change',
                             'start': 1, 'duration': 3, 'hook': 'Review hook'}]}), encoding='utf-8')
        pending = self.project / 'out' / 'pending.json'
        editor.revise_plan(original, decisions, pending)
        blocked_out = self.project / 'out' / 'blocked'
        with self.assertRaisesRegex(ValueError, 'CAPTIONS_REVIEW_REQUIRED'):
            editor.video_factory.render(pending, clearance, blocked_out)
        self.assertFalse(blocked_out.exists())
        revised = self.project / 'out' / 'rebound.json'
        editor.revise_plan(original, decisions, revised, srt=srt)
        data = json.loads(revised.read_text(encoding='utf-8'))
        self.assertEqual(original.read_bytes(), before)
        self.assertFalse(data['clips'][0]['subtitle_retranscription_required'])
        self.assertEqual(data['clips'][0]['subtitles'][0]['start'], 0.0)
        self.assertEqual(data['clips'][0]['subtitle_source_sha256'], editor.video_factory.sha256(srt))
        # Windows drive letters, spaces, and apostrophes in parent paths must
        # not be embedded inside the FFmpeg subtitle filtergraph.
        out = self.project / 'out' / "review's space"
        result = editor.video_factory.render(revised, clearance, out)
        qa = json.loads(Path(result['qa']).read_text(encoding='utf-8'))
        self.assertEqual(result['rendered'], 1)
        self.assertFalse(qa['published'])
        self.assertFalse(qa['editorial_approved'])
        self.assertEqual(qa['status'], 'MEDIA_RENDERED_REVIEW_REQUIRED')
        mp4 = Path(qa['videos'][0]['file'])
        self.assertEqual(editor.video_factory.sha256(mp4), qa['videos'][0]['sha256'])
        captions = (mp4.parent / '01-captions.srt').read_text(encoding='utf-8')
        self.assertIn('Early source line', captions)
        self.assertIn('Later source line', captions)
        self.assertIn('Review hook', captions)
        self.assertEqual(editor.video_factory.media_probe(mp4)['width'], 1080)
        self.assertEqual(editor.video_factory.media_probe(mp4)['height'], 1920)
        subprocess.run(['ffmpeg', '-v', 'error', '-i', str(mp4), '-f', 'null', '-'],
                       check=True, timeout=60)

    def test_retime_explicit_silent_review_and_invalid_srt(self):
        path = self.make_plan()
        decisions = self.project / 'decisions.json'
        decisions.write_text(json.dumps({'decisions': [{'clip': 1, 'action': 'change', 'start': 1}]}))
        empty = self.project / 'empty.srt'
        empty.write_text('')
        with self.assertRaises(ValueError):
            editor.revise_plan(path, decisions, self.project / 'invalid.json', srt=empty)
        with self.assertRaises(ValueError):
            editor.revise_plan(path, decisions, self.project / 'both.json', srt=empty, no_speech_reviewed=True)
        output = self.project / 'silent.json'
        editor.revise_plan(path, decisions, output, no_speech_reviewed=True)
        clip = json.loads(output.read_text())['clips'][0]
        self.assertFalse(clip['subtitle_retranscription_required'])
        self.assertEqual(clip['subtitle_review_basis'], 'OPERATOR_CONFIRMED_NO_SPEECH_REVIEW_REQUIRED')


if __name__ == '__main__':
    unittest.main()
