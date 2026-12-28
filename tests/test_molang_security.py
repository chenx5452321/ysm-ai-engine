"""Security and regression tests for Molang expression evaluation."""
from __future__ import annotations

import ast
import math
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from ysm_engine.renderer import _eval_molang


class TestMolangEvaluator(unittest.TestCase):
    def test_valid_molang_expressions(self):
        self.assertAlmostEqual(_eval_molang("math.sin(q.anim_time * 180)", 0.5), 1.0, places=6)
        self.assertAlmostEqual(_eval_molang("math.cos(query.life_time * 180)", 1.0), -1.0, places=6)
        self.assertAlmostEqual(_eval_molang("-math.sin(q.anim_time * 150 - 30) * 2.0", 0.2), 0.0, places=6)
        self.assertAlmostEqual(_eval_molang("2.5 + math.abs(-3.5)", 0.0), 6.0, places=6)
        self.assertAlmostEqual(_eval_molang("math.clamp(query.modified_distance_moved, 0, 5)", 2.0), 5.0, places=6)
        self.assertAlmostEqual(_eval_molang("math.min(10, math.max(-2, 3))", 0.0), 3.0, places=6)
        self.assertAlmostEqual(_eval_molang("math.pi * 2", 0.0), math.pi * 2, places=6)
        self.assertEqual(_eval_molang(12.5, 0.0), 12.5)
        self.assertEqual(_eval_molang(True, 0.0), 0.0)
        self.assertEqual(_eval_molang("1 / 0", 0.0), 0.0)

    def test_rejects_code_injection_and_dos_payloads(self):
        payloads = [
            "().__class__.__base__.__subclasses__()",
            "[c for c in ().__class__.__base__.__subclasses__()]",
            "__import__('os').system('echo should_not_run')",
            "open('pyproject.toml').read()",
            "(lambda: 42)()",
            "abs(x=-1)",
            "9 ** 9 ** 9",
            "math.pow(10, 500)",
            "-(" * 40 + "1" + ")" * 40,
            "1+" * 1500 + "1",
            "__builtins__",
        ]
        for expr in payloads:
            self.assertEqual(_eval_molang(expr, 1.0), 0.0, f"Payload should evaluate safely to 0.0: {expr[:40]}")

    def test_no_dynamic_eval_in_molang_implementations(self):
        renderer_src = (ROOT / "ysm_engine" / "renderer.py").read_text(encoding="utf-8")
        tree = ast.parse(renderer_src)
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
                self.assertNotIn(node.func.id, ("eval", "exec", "compile"))

        js_src = (ROOT / "ysm_engine" / "viewer_static" / "js" / "molang.js").read_text(encoding="utf-8")
        self.assertNotIn("new Function", js_src)
        self.assertNotIn("eval(", js_src)


if __name__ == "__main__":
    unittest.main()
