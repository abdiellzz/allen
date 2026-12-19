"""Monthly unit economics for a B2B or B2C pilot. Inputs use a single currency."""
import argparse
import json
from decimal import Decimal, ROUND_CEILING


def evaluate(segment: str, accounts: int, learners: int, price: Decimal,
             fixed: Decimal, per_learner: Decimal, per_account: Decimal) -> dict:
    if segment not in ('B2B', 'B2C') or accounts < 1 or learners < 1:
        raise ValueError('Indica segmento, clientes de pago y estudiantes activos.')
    if any(not n.is_finite() or n < 0 for n in (price, fixed, per_learner, per_account)):
        raise ValueError('Los importes deben ser finitos y no negativos.')
    revenue = price * accounts
    variable = per_learner * learners + per_account * accounts
    contribution = revenue - variable
    threshold = None
    if contribution > 0:
        threshold = int((fixed * accounts / contribution).to_integral_value(rounding=ROUND_CEILING))
    return dict(segment=segment, revenue=str(revenue), cost=str(fixed + variable),
                operating_result=str(contribution - fixed), break_even_accounts=threshold)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('segment', choices=['B2B', 'B2C'])
    for field in ('accounts', 'learners'):
        parser.add_argument('--' + field, required=True, type=int)
    for field in ('price', 'fixed', 'per-learner', 'per-account'):
        parser.add_argument('--' + field, required=True, type=Decimal)
    try:
        print(json.dumps(evaluate(**vars(parser.parse_args()))))
    except ValueError as exc:
        parser.error(str(exc))
