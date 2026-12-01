// Turns one address search result (from OpenStreetMap's Nominatim, asked for
// with addressdetails) into the short line shown on a practitioner's card,
// for example "120 Collins Street, Melbourne VIC 3000". The full result reads
// "Collins Street, East End Theatre District, Melbourne, Victoria, 3000,
// Australia", which is too long for a card. No imports, so it can be tested
// on its own.

const STATES = {
  'victoria': 'VIC',
  'new south wales': 'NSW',
  'queensland': 'QLD',
  'south australia': 'SA',
  'western australia': 'WA',
  'tasmania': 'TAS',
  'northern territory': 'NT',
  'australian capital territory': 'ACT',
};

export function shortAddress(result) {
  const fullName = String((result && result.display_name) || '').trim();
  const a = result && result.address;
  if (!a || typeof a !== 'object') return fullName;

  const place = a.suburb || a.town || a.village || a.city || a.municipality || a.neighbourhood || '';
  let street = [a.house_number, a.road].filter(Boolean).join(' ');
  if (!street) {
    // A business or building: its name is the first part of the full result.
    const first = fullName.split(',')[0].trim();
    if (first && first !== place) street = first;
  }
  const state = STATES[String(a.state || '').toLowerCase()] || a.state || '';
  const tail = [state, a.postcode].filter(Boolean).join(' ');

  const line = [[street, place].filter(Boolean).join(', '), tail].filter(Boolean).join(' ');
  return line || fullName;
}
