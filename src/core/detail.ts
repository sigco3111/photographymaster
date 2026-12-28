/** What the picture quality setting means for things that are made while a stage loads or that choose their own detail while it is drawn. */
export const detail = { /** share of the strands of hair that are drawn; 0: painted hair only */ hair: 1 };
export function setDetail(level: 'low' | 'medium' | 'high' | 'ultra') { detail.hair = level === 'low' ? 0 : level === 'medium' ? 0.6 : 1; }
