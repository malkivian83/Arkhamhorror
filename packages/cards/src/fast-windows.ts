import { offerFastAnywhere } from '@lcg/engine'

/**
 * Assets whose [fast] abilities have no "during your turn" limit (RR "Fast"): they are offered
 * in tests, other phases and other investigators' turns too. The ones limited to "an
 * investigator's turn" (03266, 10108, 08594, 08721) check it in their own abilities.
 */
offerFastAnywhere(
  `01018 01028 01058 01063 01076 01518 01528 01558 01563 01576 02079 02116 02117 02215 02219
  02265 03112 03182a 03266 03271 04018 06020 07021 08587 08590 08594 08620 08721 08736 08738
  09033 09119 10021 10022 10108 10611b 10701 11033 11050 11089 12002 12061 53012 54003 60309
  60452 60455 60456 60509 60570 60573 71029 71030 71042 71052 88033`.split(/\s+/),
)
