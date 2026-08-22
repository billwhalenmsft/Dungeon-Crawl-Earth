import type { Attributes } from '../types';

/**
 * Floor-three class selection.
 *
 * You start with a provisional class; three floors in, once the production has
 * seen enough of you to have an opinion, the System interrupts and makes it
 * official. Each base class offers two directions, and the choice is permanent
 * for the run.
 */
export interface SpecializationDef {
  id: string;
  classId: string;
  name: string;
  tagline: string;
  description: string;
  /** How the System pitches it during the ceremony. */
  pitch: string;
  attrs: Partial<Attributes>;
  hpBonus: number;
  mpBonus: number;
  skillId: string;
}

export const SPECIALIZATIONS: SpecializationDef[] = [
  // --- Scrapyard Brawler ---
  {
    id: 'wrecking_crew',
    classId: 'scrapper',
    name: 'Wrecking Crew',
    tagline: 'Why hit one thing.',
    description:
      'You stop aiming at individuals and start aiming at rooms. Heavy, durable, and extremely bad at doorways in the best possible way.',
    pitch:
      'Designation: Wrecking Crew. Our analysts note that you have never once chosen the smaller object. We are choosing to reward that.',
    attrs: { str: 4, con: 5 },
    hpBonus: 62,
    mpBonus: 12,
    skillId: 'seismic_slam',
  },
  {
    id: 'bloodsport',
    classId: 'scrapper',
    name: 'Bloodsport',
    tagline: 'Make it last.',
    description:
      'You stop trying to end fights and start trying to win them slowly, in front of people. Bleeds, crits, and an audience that cannot look away.',
    pitch:
      'Designation: Bloodsport. Your kills take longer than average. Viewers have noticed. Viewers approve. We are leaning in.',
    attrs: { str: 4, dex: 3, con: 2, cha: 2 },
    hpBonus: 44,
    mpBonus: 16,
    skillId: 'arterial',
  },

  // --- Signal Witch ---
  {
    id: 'broadcast_tyrant',
    classId: 'signal_witch',
    name: 'Broadcast Tyrant',
    tagline: 'The feed is yours now.',
    description:
      'You stop borrowing the signal and start owning it. Enormous area damage, catastrophic signal costs, no margin for error.',
    pitch:
      'Designation: Broadcast Tyrant. You have been taking more bandwidth than you were allocated. Legal advises we make it official rather than admit we cannot stop you.',
    attrs: { int: 5, wis: 3 },
    hpBonus: 32,
    mpBonus: 45,
    skillId: 'dead_air',
  },
  {
    id: 'static_saint',
    classId: 'signal_witch',
    name: 'Static Saint',
    tagline: 'Refuse to die, loudly.',
    description:
      'You turn the broadcast inward. Sustain, shields and regeneration — the build that outlasts the floor rather than out-damaging it.',
    pitch:
      'Designation: Static Saint. You should have died on floor two. You did not. Our medical team would like to know how, and has been told to stop asking.',
    attrs: { wis: 5, con: 4 },
    hpBonus: 50,
    mpBonus: 30,
    skillId: 'carrier_wave',
  },

  // --- Feral Handler ---
  {
    id: 'apex',
    classId: 'handler',
    name: 'Apex Predator',
    tagline: 'Nothing here is faster.',
    description:
      'Speed as a weapon. You act more often than anything on the floor, and you leave before the room agrees on what happened.',
    pitch:
      'Designation: Apex Predator. Nothing on this floor has successfully cornered you. That is now a category, and you are at the top of it.',
    attrs: { dex: 4, str: 2 },
    hpBonus: 26,
    mpBonus: 18,
    skillId: 'bloodrush',
  },
  {
    id: 'snare_artist',
    classId: 'handler',
    name: 'Snare Artist',
    tagline: 'Let the floor do it.',
    description:
      'You stop outrunning things and start making sure they cannot follow. Control, slows and terrain you have quietly ruined in advance.',
    pitch:
      'Designation: Snare Artist. You have been leaving things behind you that our maintenance crews describe as, quote, deeply unfair.',
    attrs: { dex: 4, wis: 3, int: 2 },
    hpBonus: 30,
    mpBonus: 24,
    skillId: 'snare_field',
  },

  // --- Grave Comedian ---
  {
    id: 'headliner',
    classId: 'comedian',
    name: 'Headliner',
    tagline: 'You are the show now.',
    description:
      'Audience as a weapon and a healing item. Enormous viewer gain, and a bow that restores you completely while the crowd is on its feet.',
    pitch:
      'Designation: Headliner. Four separate networks have enquired about you. We told them you were unavailable. We were lying, but we told them.',
    attrs: { cha: 6, con: 2 },
    hpBonus: 32,
    mpBonus: 26,
    skillId: 'standing_ovation',
  },
  {
    id: 'heckler',
    classId: 'comedian',
    name: 'Heckler',
    tagline: 'Ruin their concentration.',
    description:
      'Crowd work aimed downward. Blinds, enrages and confusion — you win fights by making everything in the room fight badly.',
    pitch:
      'Designation: Heckler. Three separate monsters have now died in a state our behavioural team classifies as, quote, flustered.',
    attrs: { cha: 4, int: 3, dex: 2 },
    hpBonus: 26,
    mpBonus: 30,
    skillId: 'roast',
  },
];

/** The floor on which the System makes your class official. */
export const SPECIALIZATION_DEPTH = 3;

export function specializationsFor(classId: string): SpecializationDef[] {
  return SPECIALIZATIONS.filter((s) => s.classId === classId);
}

export function getSpecialization(id: string): SpecializationDef | undefined {
  return SPECIALIZATIONS.find((s) => s.id === id);
}
