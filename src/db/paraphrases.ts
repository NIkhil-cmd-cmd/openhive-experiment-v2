// Explicit paraphrase variants — semantically similar, lexically different
const explicit: Record<string, string[]> = {
  sh_001: [
    'Lights off and lock up for the night.',
    'Bedtime routine: kill lights, lock front door.',
    'Heading to sleep — shut everything down and secure the door.',
    'Power down all lights and lock up please.',
    'Night mode: all lights off and door locked.',
    'Going to bed, can you turn off the lights and lock the front?',
  ],
  sh_002: [
    'Movie time: dim lights low and set the temp.',
    'Set lights to 20% and thermostat to 70 for movie watching.',
    'Cinema mode in the living room.',
    'Preparing for a movie: dim and cozy.',
    'Cozy movie night setup — low lights, comfortable temp.',
  ],
  sh_lc_001: [
    'Total house shutdown for bedtime. Check devices, lights off everywhere, thermostat down to 65, lock up, and double-check everything.',
    'Full lockdown mode. See what devices are there, kill all lights, sleeping temp, lock door, verify status.',
    'Complete nighttime routine — inventory devices, all lights off, thermostat to sleep mode, door locked, then confirm.',
    'Shut everything down before I crash. List devices, turn off all lights, cool thermostat, lock the door, confirm it worked.',
    'Bedtime protocol: list devices → lights off → thermostat 65 → lock → verify.',
  ],
  sc_lc_001: [
    'Day reorg: show me all meetings, drop the 11am and 3pm, make a big project block 10-2, and tell the people from the cancelled ones.',
    'Overhaul my schedule. See everything, cancel 11 and 3, replace with focused work time, notify affected people.',
    'Need to restructure today. Pull up calendar, remove 11am and 3pm, block 10-2 for deep work, send heads-up to those attendees.',
    'Calendar makeover — list it all, axe the 11 and 3, create project time 10-2, remind the cancelled meeting people.',
  ],
  ir_lc_001: [
    'Market briefing: NYC weather, business news, AAPL GOOGL MSFT prices, and any breaking tech earnings news.',
    'Full market update — weather, headlines, three big tech stocks, earnings search.',
    'Give me a complete market snapshot for today.',
    'Morning market intel: weather, news, stocks, earnings.',
  ],
};

function synthesizeVariants(description: string, id: string): string[] {
  const lower = description.charAt(0).toLowerCase() + description.slice(1);
  const variants = [
    `Please handle this: ${lower}`,
    `Can you ${lower.replace(/\.$/, '')}?`,
    `I need you to ${lower}`,
    `Task: ${description}`,
    `Help me — ${lower}`,
  ];

  if (id.includes('_lc_')) {
    variants.push(
      `Multi-step request: ${lower}`,
      `This is a longer workflow — ${lower}`,
      `Execute the full sequence for: ${lower}`,
    );
  }

  return variants;
}

export function getParaphrases(taskId: string, description: string): string[] {
  return explicit[taskId] ?? synthesizeVariants(description, taskId);
}

export const paraphrases: Record<string, string[]> = {};
