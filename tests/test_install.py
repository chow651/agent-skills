import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("installer", ROOT / "scripts/install.py")
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)


class InstallTests(unittest.TestCase):
    def setUp(self):
        self.workspace = tempfile.TemporaryDirectory()
        self.addCleanup(self.workspace.cleanup)
        self.target = Path(self.workspace.name) / "skills"

    def test_silly_installs_aep_dependency(self):
        result = installer.install("codex", self.target, ["silly"])
        self.assertEqual(result["skills"], ["aep", "silly"])
        self.assertTrue((self.target / "silly/../aep/SKILL.md").resolve().is_file())
        self.assertIn("allow_implicit_invocation: false", (self.target / "aep/agents/openai.yaml").read_text(encoding="utf-8"))
        self.assertNotIn("disable-model-invocation", (self.target / "aep/SKILL.md").read_text(encoding="utf-8"))

    def test_using_simplify_installs_simplify_dependency(self):
        result = installer.install("codex", self.target, ["using-simplify"])
        self.assertEqual(result["skills"], ["simplify", "using-simplify"])
        self.assertTrue((self.target / "simplify/SKILL.md").is_file())
        self.assertTrue((self.target / "using-simplify/SKILL.md").is_file())

    def test_claude_adapter_sets_disable_model_invocation_for_explicit_skills(self):
        result = installer.install("claude", self.target)
        self.assertEqual(
            set(result["skills"]),
            {
                "aep",
                "silly",
                "diagnosing-blind-environments",
                "repo-judge",
                "ui-replica",
                "notes-for-media",
                "simplify",
                "using-simplify",
            },
        )
        self.assertIn("disable-model-invocation: true", (self.target / "aep/SKILL.md").read_text(encoding="utf-8"))
        self.assertIn("disable-model-invocation: true", (self.target / "simplify/SKILL.md").read_text(encoding="utf-8"))
        self.assertNotIn("disable-model-invocation", (self.target / "silly/SKILL.md").read_text(encoding="utf-8"))
        self.assertNotIn("disable-model-invocation", (self.target / "diagnosing-blind-environments/SKILL.md").read_text(encoding="utf-8"))
        self.assertNotIn("disable-model-invocation", (self.target / "repo-judge/SKILL.md").read_text(encoding="utf-8"))
        self.assertNotIn("disable-model-invocation", (self.target / "ui-replica/SKILL.md").read_text(encoding="utf-8"))
        self.assertNotIn("disable-model-invocation", (self.target / "notes-for-media/SKILL.md").read_text(encoding="utf-8"))
        self.assertNotIn("disable-model-invocation", (self.target / "using-simplify/SKILL.md").read_text(encoding="utf-8"))

    def test_opencode_default_target_and_single_skill_install(self):
        self.assertEqual(installer.default_target("opencode").parts[-3:], (".config", "opencode", "skills"))
        result = installer.install("opencode", self.target, ["notes-for-media"])
        self.assertEqual(result["skills"], ["notes-for-media"])
        self.assertTrue((self.target / "notes-for-media/scripts/transcribe.py").is_file())
        self.assertFalse((self.target / "aep").exists())

    def test_engineering_skills_include_references(self):
        result = installer.install("codex", self.target, ["diagnosing-blind-environments", "repo-judge", "ui-replica"])
        self.assertEqual(result["skills"], ["diagnosing-blind-environments", "repo-judge", "ui-replica"])
        self.assertTrue((self.target / "diagnosing-blind-environments/references/case-hackertube.md").is_file())
        self.assertTrue((self.target / "repo-judge/references/matrix-method.md").is_file())
        self.assertTrue((self.target / "ui-replica/scripts/motion.mjs").is_file())
        self.assertTrue((self.target / "ui-replica/THIRD_PARTY_NOTICES.md").is_file())

    def test_dry_run_creates_nothing(self):
        result = installer.install("codex", self.target, ["silly"], dry_run=True)
        self.assertTrue(result["dry_run"])
        self.assertFalse(self.target.exists())

    def test_existing_skill_is_preserved_without_replace(self):
        (self.target / "aep").mkdir(parents=True)
        note = self.target / "aep/user-note.md"
        note.write_text("local changes", encoding="utf-8")
        with self.assertRaises(ValueError):
            installer.install("codex", self.target, ["silly"])
        self.assertEqual(note.read_text(encoding="utf-8"), "local changes")
        self.assertFalse((self.target / "silly").exists())

    def test_replace_keeps_backup_outside_skill_discovery(self):
        installer.install("codex", self.target, ["aep", "silly"])
        original = self.target / "aep/user-note.md"
        original.write_text("preserve me", encoding="utf-8")
        result = installer.install("codex", self.target, ["aep", "silly"], replace=True)
        backup = Path(result["backup"])
        self.assertFalse(backup.is_relative_to(self.target))
        self.assertEqual((backup / "aep/user-note.md").read_text(encoding="utf-8"), "preserve me")
        self.assertFalse(original.exists())

    def test_failed_update_restores_all_existing_skills(self):
        installer.install("codex", self.target, ["aep", "silly"])
        for name in ("aep", "silly"):
            (self.target / name / "user-note.md").write_text(name, encoding="utf-8")
        real_move = installer.shutil.move
        calls = 0

        def interrupted_move(source, destination):
            nonlocal calls
            calls += 1
            if calls == 2:
                raise OSError("simulated interruption")
            return real_move(source, destination)

        with patch.object(installer.shutil, "move", side_effect=interrupted_move):
            with self.assertRaises(OSError):
                installer.install("codex", self.target, ["aep", "silly"], replace=True)
        for name in ("aep", "silly"):
            self.assertEqual((self.target / name / "user-note.md").read_text(encoding="utf-8"), name)
        self.assertFalse(list(self.target.parent.glob(".agent-skills-stage-*")))

    def test_repository_target_is_rejected(self):
        with self.assertRaises(ValueError):
            installer.install("codex", ROOT / "installed", dry_run=True)

    def test_unknown_skill_is_rejected(self):
        with self.assertRaises(ValueError):
            installer.install("codex", self.target, ["unknown"], dry_run=True)
        self.assertFalse(self.target.exists())

    def test_dependency_cycle_is_rejected(self):
        circular = {
            "aep": {"dependencies": ["silly"], "implicit_invocation": False},
            "silly": {"dependencies": ["aep"], "implicit_invocation": True},
        }
        with patch.object(installer, "load_manifest", return_value=circular):
            with self.assertRaisesRegex(ValueError, "cycle"):
                installer.selection(["silly"])


if __name__ == "__main__":
    unittest.main()
