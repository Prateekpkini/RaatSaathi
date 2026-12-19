from itertools import product
import pytest
from backend.app.solver import allocate, proposals, inventory
from backend.app.domain import seed


def test_opening():
    b = seed(11)
    plans = proposals(b, inventory(b, 11))
    assert plans["nearest"]["assigned"] == {"F01": "A", "F02": "B"}
    assert plans["nearest"]["remaining"] == {"A": 1, "B": 1}
    assert plans["joint"]["assigned"] == {"F01": "B", "F02": "A", "F03": "A"}
    assert plans["joint"]["minutes"] == 15
    assert (
        plans["explanation"]
        == "Moving the family of three to B leaves four places together at A."
    )


def test_objectives_ties_and_empty():
    assert allocate([4, 2, 2], [4], [[1], [7], [8]]) == (1, 0, 0)
    assert allocate([3, 3], [3], [[9], [4]]) == (1, 0)
    assert allocate([2, 2], [2, 2], [[4, 4], [4, 4]]) == (0, 1)
    assert allocate([4], [2, 2], [[1, 2]]) == (2,)
    assert allocate([], [2], []) == ()
    assert allocate([2], [], [[]]) == (0,)
    with pytest.raises(ValueError):
        allocate([1] * 9, [4], [[1]] * 9)
    with pytest.raises(ValueError):
        allocate([], [1] * 4, [])


def test_independent_complete_ranking():
    costs = [[4, 8, 3], [None, 3, 1], [9, 2, 7], [2, 1, None]]
    sizes = [3, 2, 2, 1]
    for limits in product(range(5), repeat=3):
        valid = []
        for ids in product(range(4), repeat=4):
            matched = [i for i, j in enumerate(ids) if j < 3]
            if any(costs[i][ids[i]] is None for i in matched):
                continue
            if any(
                sum(n for n, k in zip(sizes, ids) if j == k) > limits[j]
                for j in range(3)
            ):
                continue
            valid.append(
                (
                    -sum(sizes[i] for i in matched),
                    -len(matched),
                    sum(costs[i][ids[i]] for i in matched),
                    ids,
                )
            )
        assert allocate(sizes, limits, costs) == min(valid)[-1]


@pytest.mark.parametrize("field", ["suitable", "open"])
def test_exclusions_and_locked_families(field):
    b = seed(100)
    b["sites"]["A"][field] = False
    b["families"][0].update(site="A", status="held")
    b["families"][1]["access"] = True
    b["families"][2]["consent"] = False
    for mode in ["nearest", "joint"]:
        plan = proposals(b, inventory(b, 100))[mode]
        assert plan["assigned"] == {"F01": "A"}
        assert "Consent" in plan["reasons"]["F03"]
