export interface Look { id: string; name: string; kind: 'digital' | 'film'; blurb: string; contrast: number; saturation: number; temp: number; tint: number; lift: [number, number, number]; gain: [number, number, number]; shadowTint: [number, number, number]; highTint: [number, number, number]; fade: number; mono?: boolean; monoMix?: [number, number, number]; grain: number; halation: number; css: string }
const base: Look = { id: 'neutral', name: 'Neutral', kind: 'digital', blurb: '충실한 색, 부드러운 대비.', contrast: 1, saturation: 1, temp: 0, tint: 0, lift: [0, 0, 0], gain: [1, 1, 1], shadowTint: [0, 0, 0], highTint: [0, 0, 0], fade: 0, grain: 0, halation: 0, css: '#9aa3a8' };
const L = (o: Partial<Look>): Look => ({ ...base, ...o });
export const LOOKS: Look[] = [
  base,
  L({ id: 'vivid', name: 'Vivid', blurb: '풍경을 위한 강한 초록과 파랑.', contrast: 1.12, saturation: 1.28, css: '#2f9e6e' }),
  L({ id: 'portrait', name: 'Portrait', blurb: '부드러운 대비, 따뜻한 피부.', contrast: 0.95, saturation: 0.98, temp: 0.12, highTint: [0.03, 0.01, -0.01], css: '#e0a98b' }),
  L({ id: 'sport', name: 'Press', blurb: '통신사 송고를 위한 깨끗하고 밝고 중립적인 색.', contrast: 1.06, saturation: 1.08, gain: [1.03, 1.03, 1.03], css: '#c7d0d6' }),
  L({ id: 'mono', name: 'Monochrome', blurb: '레드 필터의 강도를 지닌 디지털 흑백.', contrast: 1.18, mono: true, monoMix: [0.45, 0.45, 0.1], css: '#777' }),
  L({ id: 'amber400', name: 'Amber 400', kind: 'film', blurb: '따뜻한 인물 네거티브. 크리미한 하이라이트, 열린 그림자.', contrast: 0.92, saturation: 0.95, temp: 0.22, fade: 0.05, shadowTint: [0.0, 0.015, 0.02], highTint: [0.05, 0.03, -0.03], grain: 0.35, halation: 0.3, css: '#e8b25c' }),
  L({ id: 'meadow160', name: 'Meadow 160', kind: 'film', blurb: '고운 입자의 인물 네거티브. 부드러운 초록, 온화한 피부, 긴 하이라이트.', contrast: 0.94, saturation: 0.92, temp: 0.08, fade: 0.03, shadowTint: [0, 0.012, 0.006], highTint: [0.025, 0.018, -0.008], grain: 0.14, halation: 0.12, css: '#a9b88a' }),
  L({ id: 'velour50', name: 'Velour 50', kind: 'film', blurb: '채도 높은 슬라이드 필름. 가차 없고 눈부십니다.', contrast: 1.22, saturation: 1.42, shadowTint: [0.01, -0.005, 0.03], grain: 0.12, halation: 0.1, css: '#c03a5b' }),
  L({ id: 'tungsten800', name: 'Tungsten 800', kind: 'film', blurb: '영화용 필름. 청록의 밤, 램프 주위의 붉은 후광.', contrast: 1.02, saturation: 1.02, temp: -0.42, shadowTint: [-0.01, 0.03, 0.05], grain: 0.5, halation: 1, css: '#2c7f8f' }),
  L({ id: 'press400', name: 'Press 400 B&W', kind: 'film', blurb: '고전 르포 흑백. 거칠고 정직한 입자.', contrast: 1.25, mono: true, grain: 0.7, css: '#444' }),
  L({ id: 'expired', name: 'Expired ’94', kind: 'film', blurb: '서랍 속에서 잊힌 필름. 자홍빛 그림자, 우유빛 검정.', contrast: 0.88, saturation: 0.82, temp: 0.1, tint: -0.5, fade: 0.14, shadowTint: [0.06, 0, 0.05], highTint: [0.03, 0.04, -0.05], grain: 0.65, halation: 0.4, css: '#b77fa3' }),
  L({ id: 'instant', name: 'Instant', kind: 'film', blurb: '청록 그림자의 부드러운 일체형 필름.', contrast: 0.94, saturation: 0.88, temp: 0.08, fade: 0.1, shadowTint: [-0.01, 0.03, 0.045], highTint: [0.05, 0.035, -0.02], grain: 0.2, halation: 0.15, css: '#d8cba6' }),
  L({ id: 'phone', name: 'Phone HDR', blurb: '계산으로 만든 색. 들어 올린 그림자, 또렷한 색.', contrast: 0.9, saturation: 1.16, fade: 0.03, css: '#5aa9e6' }),
];
export const lookById = (id: string) => LOOKS.find(l => l.id === id) ?? LOOKS[0];

/** The print of a place: a light grade under every look, so that each stage has its own photographic character. The tone `mid` stays where it is, so exposure and scores do not move. */
export interface Grade {
  /** 0..0.05: how far the darkest tones are pulled down to black */ black: number; /** 0..0.4: steeper around the middle, soft at both ends */ contrast: number; /** 0..1: the tone (as displayed) that contrast turns around, about the mean of the pictures taken here */ mid: number; /** 0..0.3: contrast between a spot and its surroundings */ clarity: number;
  /** 1 = as rendered */ saturation: number; /** 0..0.5: extra colour for pale tones only */ vibrance: number; /** added to dark and to bright tones */ shadow: [number, number, number]; high: [number, number, number];
  /** 1 = normal glow around lights */ bloom: number; /** 0..2: visible sun beams in the air */ shafts: number; /** 1..2: darkness where things touch; higher where many lamps leave no shadow of their own */ contact: number;
}
const gr = (o: Partial<Grade>): Grade => ({ black: 0.01, contrast: 0.1, mid: 0.44, clarity: 0.12, saturation: 1, vibrance: 0.12, shadow: [0, 0, 0], high: [0, 0, 0], bloom: 1, shafts: 1, contact: 1, ...o });
export const GRADES: Record<string, Grade> = {
  default: gr({}),
  /* wet blue hour: ink-blue shadows against amber windows */ street: gr({ black: 0.008, contrast: 0.1, mid: 0.28, clarity: 0.15, shadow: [-0.01, 0.002, 0.02], high: [0.028, 0.012, -0.016], bloom: 1.25, vibrance: 0.1, contact: 1.5 }),
  /* floodlights: clean, cool and hard */ sports: gr({ black: 0.018, contrast: 0.15, mid: 0.4, clarity: 0.15, shadow: [-0.01, 0, 0.012], high: [0.004, 0.006, 0.01], vibrance: 0.06, bloom: 1.1, shafts: 0.4, contact: 1.4 }),
  /* first light: cool hollows, peach on the peaks, gentle */ nature: gr({ black: 0.008, contrast: 0.09, mid: 0.36, clarity: 0.15, saturation: 0.95, shadow: [-0.012, 0.004, 0.014], high: [0.026, 0.012, -0.01], vibrance: 0.1, shafts: 0.7 }),
  /* late sun on brick: warm lights, slightly green shadows, like print film */ hipster: gr({ black: 0.008, contrast: 0.09, mid: 0.42, clarity: 0.12, shadow: [-0.01, 0.006, 0.008], high: [0.028, 0.014, -0.014], vibrance: 0.1 }),
  /* dust and gold */ wildlife: gr({ black: 0.014, contrast: 0.12, mid: 0.46, clarity: 0.16, shadow: [0.004, -0.002, 0.006], high: [0.02, 0.012, -0.012], vibrance: 0.14 }),
  /* news: neutral, crisp, a little cool in the shade */ reporter: gr({ black: 0.01, contrast: 0.12, mid: 0.44, clarity: 0.17, saturation: 1.02, vibrance: 0.2, shadow: [-0.008, 0, 0.012], high: [0.014, 0.008, -0.004] }),
  /* night market: deep blacks, glowing reds, teal in the dark */ food: gr({ black: 0.012, contrast: 0.12, mid: 0.32, clarity: 0.15, shadow: [-0.012, 0.004, 0.01], high: [0.024, 0.01, -0.012], bloom: 1.2, vibrance: 0.05, contact: 1.7 }),
  /* wedding: creamy lights, airy, soft */ event: gr({ black: 0.006, contrast: 0.08, mid: 0.36, clarity: 0.12, shadow: [0, 0.002, 0.008], high: [0.024, 0.014, -0.006], vibrance: 0.16, contact: 1.25 }),
};
