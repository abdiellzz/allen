from decimal import Decimal as D

import pytest

from tools.pilot_economics import evaluate


def test_costs_include_support_and_active_students():
    estimate = evaluate('B2B', 2, 20, D('100'), D('101'), D('4'), D('10'))
    assert estimate['operating_result'] == '-1'
    assert estimate['break_even_accounts'] == 3


def test_no_break_even_at_negative_contribution():
    assert evaluate('B2C', 2, 2, D(1), D(5), D(2), D(0))['break_even_accounts'] is None
    with pytest.raises(ValueError):
        evaluate('B2C', 0, 2, D(1), D(5), D(2), D(0))
