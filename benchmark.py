"""Run all ordered synthetic cases and cross-check with independent partition sums."""

from itertools import product
from pathlib import Path
import json

from backend.app.solver import allocate


def measure():
    counts = dict(cases=0, feasible=0, nearest=0, largest=0, joint=0)
    for sizes in product(range(2, 5), repeat=3):
        sums = {0}
        for size in sizes:
            sums |= {n + size for n in sums}
        for caps in product(range(1, 7), repeat=2):
            possible = any(a <= caps[0] and sum(sizes) - a <= caps[1] for a in sums)
            for preference in product(range(2), repeat=3):
                costs = [(1, 2) if p == 0 else (2, 1) for p in preference]
                counts["cases"] += 1
                counts["feasible"] += possible
                for mode in ("nearest", "largest", "joint"):
                    result = allocate(sizes, caps, costs, mode)
                    assert len(result) == 3 and set(result) <= {0, 1, 2}
                    for j in range(2):
                        assert (
                            sum(n for n, k in zip(sizes, result) if k == j) <= caps[j]
                        )
                    success = 2 not in result
                    if mode == "joint":
                        assert success == possible, (sizes, caps, preference)
                    counts[mode] += success
    counts["gain"] = counts["joint"] - counts["nearest"]
    return counts


if __name__ == "__main__":
    result = measure()
    print(result)
    assert result == dict(
        cases=7776, feasible=2064, nearest=1736, largest=1944, joint=2064, gain=328
    )
    output = Path("src/benchmark.json")
    output.parent.mkdir(exist_ok=True)
    generated = json.dumps(result, indent=2) + "\n"
    # Avoid invalidating active Vite sessions when verification changes nothing.
    if not output.exists() or output.read_text(encoding="utf-8") != generated:
        output.write_text(generated, encoding="utf-8")
