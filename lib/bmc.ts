/** Standard Business Model Canvas section keys (stored in JSONB). */
export const BMC_BLOCKS = [
  { key: 'key_partners', label: 'Key partners', short: 'Who helps you deliver?', area: 'kp' as const },
  { key: 'key_activities', label: 'Key activities', short: 'What do you do every day?', area: 'ka' as const },
  { key: 'key_resources', label: 'Key resources', short: 'What assets do you rely on?', area: 'kr' as const },
  { key: 'value_propositions', label: 'Value propositions', short: 'Why choose you?', area: 'vp' as const },
  { key: 'customer_relationships', label: 'Customer relationships', short: 'How do you acquire & retain?', area: 'cr' as const },
  { key: 'channels', label: 'Channels', short: 'How do you reach customers?', area: 'ch' as const },
  { key: 'customer_segments', label: 'Customer segments', short: 'Who are your customers?', area: 'cs' as const },
  { key: 'cost_structure', label: 'Cost structure', short: 'What drives your costs?', area: 'cost' as const },
  { key: 'revenue_streams', label: 'Revenue streams', short: 'How do you make money?', area: 'rev' as const },
] as const;

export type BmcBlockKey = (typeof BMC_BLOCKS)[number]['key'];

export function emptyBmcBlocks(): Record<BmcBlockKey, string> {
  return Object.fromEntries(BMC_BLOCKS.map((b) => [b.key, ''])) as Record<BmcBlockKey, string>;
}
