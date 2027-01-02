"""
SymPy Mathematical & Physics Verification Gate for Mahesh IES Academy Shorts.

Verifies numerical calculations and algebraic formulas in generated storyboards
BEFORE TTS synthesis or video rendering, preventing AI arithmetic/unit hallucinations.
"""

import json
import re
import sympy as sp
from sympy.parsing.sympy_parser import (
    convert_xor,
    implicit_multiplication_application,
    parse_expr,
    standard_transformations,
)

TRANSFORMATIONS = standard_transformations + (
    implicit_multiplication_application,
    convert_xor,
)


def evaluate_math_expression(expr_str: str) -> float | None:
    """Safely parse and evaluate a mathematical expression string using SymPy."""
    if not expr_str or not isinstance(expr_str, str):
        return None
    cleaned = expr_str.strip()
    cleaned = cleaned.replace("×", "*").replace("÷", "/").replace("−", "-")
    try:
        expr = parse_expr(cleaned, transformations=TRANSFORMATIONS)
        val = complex(expr.evalf())
        if abs(val.imag) > 1e-9:
            return None
        return float(val.real)
    except Exception:
        return None


def verify_numerical_check(expr_str: str, expected: float, rel_tol: float = 0.01) -> tuple[bool, float | None]:
    """Check whether SymPy's evaluation of `expr_str` matches `expected` within `rel_tol`."""
    computed = evaluate_math_expression(expr_str)
    if computed is None:
        return False, None
    denom = max(1e-9, abs(float(expected)))
    is_ok = abs(computed - float(expected)) / denom <= rel_tol
    return is_ok, computed


def _format_number(val: float) -> str:
    if abs(val - round(val)) < 1e-6:
        return str(int(round(val)))
    return f"{val:.3g}" if abs(val) < 0.1 or abs(val) >= 10000 else f"{val:.2f}".rstrip("0").rstrip(".")


def verify_concept_storyboard_math(storyboard: dict) -> dict:
    """
    Inspect every slide in `storyboard` that includes a `sympy_check` dict:
      {"expr": "(10e6 * 50) / 8e6", "expected": 62.5, "unit": "MPa"}
    If SymPy detects an arithmetic mismatch, replace the wrong number in the slide's
    card bodies and spoken speech with the exact SymPy-verified value.
    """
    slides = storyboard.get("slides") or []
    for idx, slide in enumerate(slides, start=1):
        chk = slide.get("sympy_check")
        if not isinstance(chk, dict):
            continue
        expr_str = str(chk.get("expr") or "").strip()
        expected_raw = chk.get("expected")
        if not expr_str or expected_raw is None:
            continue
        try:
            expected_val = float(expected_raw)
        except (TypeError, ValueError):
            continue

        ok, computed = verify_numerical_check(expr_str, expected_val)
        if computed is None:
            print(f"[SymPy] Slide {idx}: could not parse '{expr_str}', skipping check.")
            continue

        if ok:
            print(f"[SymPy Verified] Slide {idx}: {expr_str} = {_format_number(computed)}")
        else:
            exp_str = _format_number(expected_val)
            comp_str = _format_number(computed)
            print(f"[SymPy Fix] Slide {idx}: {expr_str} expected={exp_str} -> corrected={comp_str}")
            chk["expected"] = computed
            # Patch wrong value in cards & speech if present
            pat = re.compile(rf"\b{re.escape(exp_str)}\b")
            for c in slide.get("cards") or []:
                if isinstance(c.get("body"), str):
                    c["body"] = pat.sub(comp_str, c["body"])
            if isinstance(slide.get("speech"), str):
                slide["speech"] = pat.sub(comp_str, slide["speech"])

    return storyboard
