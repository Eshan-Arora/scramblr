export const milestoneNames = ['UBR · Orozco', 'Eight-movers', 'First setups', 'Familiar setups', 'Other setups', 'Advanced'];
export type CommFocus = { names: string[] };

// One entry per drill, with the starting direction of each family.
// Group by shared setups, inserts and dependencies. Stable membership keeps
// changing a preference from shifting unrelated pairs into another drill.
export const families = [
  // UBR
  'BG BP BS', 'BH BO BL', 'BK BT BF BR', 'BE BI BX BU', 'BD AB BV BW',
  // Eight-movers
  'DG DP DS', 'AG AP AS', 'EQ EF QR HQ', 'PT PL PH', 'FS FR',
  // First setups
  'DH DL DO', 'DK DT AK AT', 'AH AL AO AF', 'EX IX PX PU',
  'GK KO KS', 'KL FK IK KU', 'HL HT LT', 'DU FT NW', 'PR OS ST',
  // Familiar setups
  'DN DR DE AD', 'DQ AQ EG ES', 'DW AW HW', 'EL ET IL IT', 'EU EV EW',
  'EO IQ IO', 'EK HK NO GN', 'KX RX NX', 'FP FG FO FL', 'EP QV KR',
  'GQ PQ KQ FU QS', 'FQ KW LX TV', 'IP IU HI', 'NU RU OU',
  'FV FW LV', 'TU HV LW IW', 'GH GI GX', 'HN HR NR', 'OP OR OX',
  'GR LR RT', 'LN NT', 'RV SV NV',
  // Other setups
  'DX AI EI EH', 'NS KN OQ', 'QT QX QW FH', 'LQ FX GT SR', 'GP PS GO GS',
  'UW WX SU UX', 'RW GW SW', 'KT HO LO LS', 'TX IS',
  // Advanced
  'DV PW AV EN IN', 'UV VW VX', 'AN AU AX', 'QU NP GV IV', 'FN OV HU IR',
].map(row => row.split(' '));

// Algorithm preferences can move a drill to another milestone. Validate
// the identifiers independently of the device's current algorithm choices.
const targets = new Set(milestoneNames.flatMap(name => [name, ...families.map(([first]) => name + ':' + first)]));

export function validFocusChange(entity: string, action: string, payload: Record<string, unknown>) {
  if (entity !== 'three-style' || (action !== 'create' && action !== 'edit')) return false;
  if (Object.keys(payload).length !== 1) return false;
  const { names } = payload;
  return Array.isArray(names) && names.length > 0 && names.length <= targets.size
    && names.every(name => targets.has(name)) && new Set(names).size === names.length;
}
