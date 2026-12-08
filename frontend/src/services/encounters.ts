import type { Body, Encounter, Snapshot } from '../types'

// Minor-planet designations and major-body NAIF IDs reuse the same number space.
export function isEncounterObject(body: Body, encounter: Encounter) {
  return (
    (body.kind === 'Asteroid' || body.kind === 'Dwarf planet') &&
    body.designation === encounter.designation
  )
}

export function encounterBody(snapshot: Snapshot, encounter?: Encounter) {
  return encounter && snapshot.bodies.find((body) => isEncounterObject(body, encounter))
}

export function involvesBody(body: Body, encounter: Encounter) {
  return body.id === encounter.target || isEncounterObject(body, encounter)
}
