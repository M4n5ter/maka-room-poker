export const SUPPORTED_LOCALES = [
  'en',
  'zh-CN',
  'zh-TW',
  'zh-HK',
  'ja',
  'ko',
  'es',
  'fr',
  'de',
  'pt-BR',
  'ru',
  'it',
] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export interface PokerMessages {
  title: string;
  tableWatermark: string;
  handNumber: (n: number) => string;
  seatedCount: (seated: number, max: number) => string;
  potLabel: (amount: string) => string;
  mainPot: (amount: string) => string;
  sidePot: (idx: number, amount: string) => string;
  connecting: string;
  spectating: (detail: string) => string;
  tableFull: string;
  waitingMorePlayers: string;
  readyToDeal: string;
  handComplete: string;
  waitingForActor: (name: string, isAgent: boolean) => string;
  agentTag: string;
  humanTag: string;
  youTag: string;
  thinking: string;
  sitSeat: (num: number) => string;
  openSeat: (num: number) => string;
  sitDown: (stack: string) => string;
  standUp: string;
  rebuy: (stack: string) => string;
  dealFirstHand: string;
  dealNextHand: string;
  fold: string;
  check: string;
  call: (amount: string) => string;
  bet: (amount: string) => string;
  raise: (amount: string) => string;
  allIn: string;
  minPreset: string;
  halfPotPreset: string;
  potPreset: string;
  dragChips: string;
  dropOnFelt: string;
  wonPot: (name: string, amount: string) => string;
  splitPot: (name: string, extra: number, amount: string) => string;
  allOpponentsFolded: string;
  showdownFallback: string;
  phases: Record<'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown', string>;
  handCategories: Record<
    | 'royal_flush'
    | 'straight_flush'
    | 'four_of_a_kind'
    | 'full_house'
    | 'flush'
    | 'straight'
    | 'three_of_a_kind'
    | 'two_pair'
    | 'one_pair'
    | 'high_card',
    string
  >;
  actions: {
    fold: string;
    check: string;
    call: (amount: string) => string;
    bet: (amount: string) => string;
    raise: (amount: string) => string;
    allIn: (amount: string) => string;
    sb: (amount: string) => string;
    bb: (amount: string) => string;
    allInSb: (amount: string) => string;
    allInBb: (amount: string) => string;
  };
  errors: {
    staleTurn: string;
    notYourTurn: string;
    alreadySeated: string;
    tableFull: string;
    notSeated: string;
    handInProgress: string;
    needTwoPlayers: string;
    cannotCheck: string;
    nothingToCall: string;
    raiseLocked: string;
    invalidRaise: string;
    rebuyOnlyAtZero: string;
    generic: (raw: string) => string;
  };
}

export function normalizeLocale(raw: unknown): SupportedLocale {
  if (typeof raw !== 'string') return 'en';
  const cleaned = raw.trim().replace(/_/g, '-');
  if (!cleaned) return 'en';
  const parts = cleaned.toLowerCase().split('-').filter(Boolean);
  const lang = parts[0];
  if (!lang) return 'en';

  if (lang === 'zh' || lang === 'yue') {
    if (lang === 'yue') return 'zh-HK';
    if (parts.includes('hk') || parts.includes('mo')) return 'zh-HK';
    if (parts.includes('tw') || parts.includes('hant')) return 'zh-TW';
    if (parts.includes('cn') || parts.includes('sg') || parts.includes('hans')) return 'zh-CN';
    return 'zh-CN';
  }
  switch (lang) {
    case 'ja':
      return 'ja';
    case 'ko':
      return 'ko';
    case 'es':
      return 'es';
    case 'fr':
      return 'fr';
    case 'de':
      return 'de';
    case 'pt':
      return 'pt-BR';
    case 'ru':
      return 'ru';
    case 'it':
      return 'it';
    case 'en':
    default:
      return 'en';
  }
}

const EN: PokerMessages = {
  title: "Texas Hold'em",
  tableWatermark: "NO-LIMIT TEXAS HOLD'EM",
  handNumber: (n) => `Hand #${n}`,
  seatedCount: (s, m) => `${s}/${m} Seated`,
  potLabel: (a) => `POT ${a}`,
  mainPot: (a) => `Main ${a}`,
  sidePot: (i, a) => `Side ${i} ${a}`,
  connecting: 'Connecting to poker table…',
  spectating: (d) => `Spectating · ${d}`,
  tableFull: 'Table Full',
  waitingMorePlayers: 'Waiting for at least 2 players to sit down',
  readyToDeal: 'Ready to deal',
  handComplete: 'Hand complete — ready for next deal',
  waitingForActor: (name, isAgent) => `Waiting for ${name}${isAgent ? ' (AI)' : ''}…`,
  agentTag: 'AI',
  humanTag: 'HUMAN',
  youTag: 'YOU',
  thinking: 'Thinking…',
  sitSeat: (n) => `Sit · #${n}`,
  openSeat: (n) => `Open #${n}`,
  sitDown: (s) => `Sit Down (${s})`,
  standUp: 'Stand Up',
  rebuy: (s) => `Rebuy ${s}`,
  dealFirstHand: 'Deal First Hand',
  dealNextHand: 'Deal Next Hand',
  fold: 'Fold',
  check: 'Check',
  call: (a) => `Call ${a}`,
  bet: (a) => `Bet ${a}`,
  raise: (a) => `Raise ${a}`,
  allIn: 'All-In',
  minPreset: 'Min',
  halfPotPreset: '½ Pot',
  potPreset: 'Pot',
  dragChips: 'Drag Chips',
  dropOnFelt: 'Drop on Felt',
  wonPot: (name, a) => `${name} won ${a}`,
  splitPot: (name, extra, a) => `Split Pot · ${name} +${extra} won ${a}`,
  allOpponentsFolded: 'All opponents folded',
  showdownFallback: 'Showdown',
  phases: {
    waiting: 'LOBBY',
    preflop: 'PRE-FLOP',
    flop: 'FLOP',
    turn: 'TURN',
    river: 'RIVER',
    showdown: 'SHOWDOWN',
  },
  handCategories: {
    royal_flush: 'Royal Flush',
    straight_flush: 'Straight Flush',
    four_of_a_kind: 'Four of a Kind',
    full_house: 'Full House',
    flush: 'Flush',
    straight: 'Straight',
    three_of_a_kind: 'Three of a Kind',
    two_pair: 'Two Pair',
    one_pair: 'One Pair',
    high_card: 'High Card',
  },
  actions: {
    fold: 'Fold',
    check: 'Check',
    call: (a) => `Call ${a}`,
    bet: (a) => `Bet ${a}`,
    raise: (a) => `Raise ${a}`,
    allIn: (a) => `All-In ${a}`,
    sb: (a) => `SB ${a}`,
    bb: (a) => `BB ${a}`,
    allInSb: (a) => `All-In SB ${a}`,
    allInBb: (a) => `All-In BB ${a}`,
  },
  errors: {
    staleTurn: 'Table state updated — please act again',
    notYourTurn: 'Not your turn to act',
    alreadySeated: 'You are already seated at this table',
    tableFull: 'The table is full',
    notSeated: 'You are not seated at the table',
    handInProgress: 'A hand is already in progress',
    needTwoPlayers: 'At least 2 players with chips are required',
    cannotCheck: 'Cannot check facing a bet',
    nothingToCall: 'Nothing to call — check instead',
    raiseLocked: 'Raising is locked after a short all-in',
    invalidRaise: 'Raise amount is outside the legal range',
    rebuyOnlyAtZero: 'Rebuy is only available when stack is 0',
    generic: (raw) => raw,
  },
};

const ZH_CN: PokerMessages = {
  title: '德州扑克',
  tableWatermark: '无限制德州扑克',
  handNumber: (n) => `第 ${n} 手`,
  seatedCount: (s, m) => `已入座 ${s}/${m}`,
  potLabel: (a) => `底池 ${a}`,
  mainPot: (a) => `主池 ${a}`,
  sidePot: (i, a) => `边池${i} ${a}`,
  connecting: '正在连接牌桌…',
  spectating: (d) => `观战中 · ${d}`,
  tableFull: '牌桌已满',
  waitingMorePlayers: '至少需要 2 位玩家入座',
  readyToDeal: '已就绪，可以发牌',
  handComplete: '本手已结束，可发下一手',
  waitingForActor: (name, isAgent) => `等待 ${name}${isAgent ? ' (AI)' : ''} 行动…`,
  agentTag: 'AI',
  humanTag: '人类',
  youTag: '我',
  thinking: '思考中…',
  sitSeat: (n) => `入座 · #${n}`,
  openSeat: (n) => `空位 #${n}`,
  sitDown: (s) => `入座 (${s})`,
  standUp: '离座',
  rebuy: (s) => `重买 ${s}`,
  dealFirstHand: '发第一手牌',
  dealNextHand: '发下一手',
  fold: '弃牌',
  check: '过牌',
  call: (a) => `跟注 ${a}`,
  bet: (a) => `下注 ${a}`,
  raise: (a) => `加注至 ${a}`,
  allIn: '全下',
  minPreset: '最小',
  halfPotPreset: '半池',
  potPreset: '满池',
  dragChips: '拖筹码下注',
  dropOnFelt: '松手下注',
  wonPot: (name, a) => `${name} 赢得 ${a}`,
  splitPot: (name, extra, a) => `平分底池 · ${name} 等 ${extra + 1} 人各赢 ${a}`,
  allOpponentsFolded: '对手全部弃牌',
  showdownFallback: '摊牌结算',
  phases: {
    waiting: '等待开局',
    preflop: '翻牌前',
    flop: '翻牌圈',
    turn: '转牌圈',
    river: '河牌圈',
    showdown: '摊牌',
  },
  handCategories: {
    royal_flush: '皇家同花顺',
    straight_flush: '同花顺',
    four_of_a_kind: '四条',
    full_house: '葫芦',
    flush: '同花',
    straight: '顺子',
    three_of_a_kind: '三条',
    two_pair: '两对',
    one_pair: '一对',
    high_card: '高牌',
  },
  actions: {
    fold: '弃牌',
    check: '过牌',
    call: (a) => `跟注 ${a}`,
    bet: (a) => `下注 ${a}`,
    raise: (a) => `加注 ${a}`,
    allIn: (a) => `全下 ${a}`,
    sb: (a) => `小盲 ${a}`,
    bb: (a) => `大盲 ${a}`,
    allInSb: (a) => `全下小盲 ${a}`,
    allInBb: (a) => `全下大盲 ${a}`,
  },
  errors: {
    staleTurn: '牌局已更新，请重新操作',
    notYourTurn: '当前未轮到你行动',
    alreadySeated: '你已经入座了',
    tableFull: '牌桌已满',
    notSeated: '你尚未入座',
    handInProgress: '当前牌局正在进行中',
    needTwoPlayers: '至少需要 2 位有筹码的玩家才能发牌',
    cannotCheck: '面对下注时不能过牌',
    nothingToCall: '当前无需跟注，请选择过牌',
    raiseLocked: '短码全下未构成完整加注，本轮仅可跟注或弃牌',
    invalidRaise: '加注金额超出合法范围',
    rebuyOnlyAtZero: '仅筹码归零时可重买',
    generic: (raw) => raw,
  },
};

const ZH_TW: PokerMessages = {
  title: '德州撲克',
  tableWatermark: '無限制德州撲克',
  handNumber: (n) => `第 ${n} 手`,
  seatedCount: (s, m) => `已入座 ${s}/${m}`,
  potLabel: (a) => `底池 ${a}`,
  mainPot: (a) => `主池 ${a}`,
  sidePot: (i, a) => `邊池${i} ${a}`,
  connecting: '正在連線牌桌…',
  spectating: (d) => `觀戰中 · ${d}`,
  tableFull: '牌桌已滿',
  waitingMorePlayers: '至少需要 2 位玩家入座',
  readyToDeal: '已就緒，可以發牌',
  handComplete: '本手已結束，可發下一手',
  waitingForActor: (name, isAgent) => `等待 ${name}${isAgent ? ' (AI)' : ''} 行動…`,
  agentTag: 'AI',
  humanTag: '人類',
  youTag: '我',
  thinking: '思考中…',
  sitSeat: (n) => `入座 · #${n}`,
  openSeat: (n) => `空位 #${n}`,
  sitDown: (s) => `入座 (${s})`,
  standUp: '離座',
  rebuy: (s) => `重買 ${s}`,
  dealFirstHand: '發第一手牌',
  dealNextHand: '發下一手',
  fold: '棄牌',
  check: '過牌',
  call: (a) => `跟注 ${a}`,
  bet: (a) => `下注 ${a}`,
  raise: (a) => `加注至 ${a}`,
  allIn: '全下',
  minPreset: '最小',
  halfPotPreset: '半池',
  potPreset: '滿池',
  dragChips: '拖籌碼下注',
  dropOnFelt: '放開下注',
  wonPot: (name, a) => `${name} 贏得 ${a}`,
  splitPot: (name, extra, a) => `平分底池 · ${name} 等 ${extra + 1} 人各贏 ${a}`,
  allOpponentsFolded: '對手全部棄牌',
  showdownFallback: '攤牌結算',
  phases: {
    waiting: '等待開局',
    preflop: '翻牌前',
    flop: '翻牌圈',
    turn: '轉牌圈',
    river: '河牌圈',
    showdown: '攤牌',
  },
  handCategories: {
    royal_flush: '皇家同花順',
    straight_flush: '同花順',
    four_of_a_kind: '鐵支',
    full_house: '葫蘆',
    flush: '同花',
    straight: '順子',
    three_of_a_kind: '三條',
    two_pair: '兩對',
    one_pair: '一對',
    high_card: '高牌',
  },
  actions: {
    fold: '棄牌',
    check: '過牌',
    call: (a) => `跟注 ${a}`,
    bet: (a) => `下注 ${a}`,
    raise: (a) => `加注 ${a}`,
    allIn: (a) => `全下 ${a}`,
    sb: (a) => `小盲 ${a}`,
    bb: (a) => `大盲 ${a}`,
    allInSb: (a) => `全下小盲 ${a}`,
    allInBb: (a) => `全下大盲 ${a}`,
  },
  errors: {
    staleTurn: '牌局已更新，請重新操作',
    notYourTurn: '目前尚未輪到你行動',
    alreadySeated: '你已經入座了',
    tableFull: '牌桌已滿',
    notSeated: '你尚未入座',
    handInProgress: '目前牌局正在進行中',
    needTwoPlayers: '至少需要 2 位有籌碼的玩家才能發牌',
    cannotCheck: '面對下注時不能過牌',
    nothingToCall: '目前無需跟注，請選擇過牌',
    raiseLocked: '短碼全下未構成完整加注，本輪僅可跟注或棄牌',
    invalidRaise: '加注金額超出合法範圍',
    rebuyOnlyAtZero: '僅籌碼歸零時可重買',
    generic: (raw) => raw,
  },
};

const ZH_HK: PokerMessages = {
  ...ZH_TW,
  connecting: '正在連接牌桌…',
  dragChips: '拖籌碼落注',
  dropOnFelt: '放手落注',
  bet: (a) => `落注 ${a}`,
  actions: {
    ...ZH_TW.actions,
    bet: (a) => `落注 ${a}`,
  },
  handCategories: {
    ...ZH_TW.handCategories,
    four_of_a_kind: '四條',
    full_house: '夫佬',
    straight: '蛇',
    flush: '花',
  },
};

const JA: PokerMessages = {
  title: 'テキサスホールデム',
  tableWatermark: 'ノーリミット・テキサスホールデム',
  handNumber: (n) => `第${n}ハンド`,
  seatedCount: (s, m) => `着席 ${s}/${m}`,
  potLabel: (a) => `ポット ${a}`,
  mainPot: (a) => `メイン ${a}`,
  sidePot: (i, a) => `サイド${i} ${a}`,
  connecting: 'テーブルに接続中…',
  spectating: (d) => `観戦中 · ${d}`,
  tableFull: '満席',
  waitingMorePlayers: '着席プレイヤーが2人以上必要です',
  readyToDeal: 'ディール準備完了',
  handComplete: 'ハンド終了 — 次のディールへ',
  waitingForActor: (name, isAgent) => `${name}${isAgent ? ' (AI)' : ''} のアクション待ち…`,
  agentTag: 'AI',
  humanTag: '人間',
  youTag: 'あなた',
  thinking: '思考中…',
  sitSeat: (n) => `着席 · #${n}`,
  openSeat: (n) => `空席 #${n}`,
  sitDown: (s) => `着席 (${s})`,
  standUp: '離席',
  rebuy: (s) => `リバイ ${s}`,
  dealFirstHand: '最初のハンドを配る',
  dealNextHand: '次のハンドを配る',
  fold: 'フォールド',
  check: 'チェック',
  call: (a) => `コール ${a}`,
  bet: (a) => `ベット ${a}`,
  raise: (a) => `レイズ ${a}`,
  allIn: 'オールイン',
  minPreset: '最小',
  halfPotPreset: '½ポット',
  potPreset: 'ポット',
  dragChips: 'チップをドラッグ',
  dropOnFelt: '卓上で離してベット',
  wonPot: (name, a) => `${name} が ${a} を獲得`,
  splitPot: (name, extra, a) => `チョップ · ${name} 他${extra}名が ${a} を獲得`,
  allOpponentsFolded: '全員フォールド',
  showdownFallback: 'ショーダウン',
  phases: {
    waiting: 'ロビー',
    preflop: 'プリフロップ',
    flop: 'フロップ',
    turn: 'ターン',
    river: 'リバー',
    showdown: 'ショーダウン',
  },
  handCategories: {
    royal_flush: 'ロイヤルフラッシュ',
    straight_flush: 'ストレートフラッシュ',
    four_of_a_kind: 'フォーカード',
    full_house: 'フルハウス',
    flush: 'フラッシュ',
    straight: 'ストレート',
    three_of_a_kind: 'スリーカード',
    two_pair: 'ツーペア',
    one_pair: 'ワンペア',
    high_card: 'ハイカード',
  },
  actions: {
    fold: 'フォールド',
    check: 'チェック',
    call: (a) => `コール ${a}`,
    bet: (a) => `ベット ${a}`,
    raise: (a) => `レイズ ${a}`,
    allIn: (a) => `オールイン ${a}`,
    sb: (a) => `SB ${a}`,
    bb: (a) => `BB ${a}`,
    allInSb: (a) => `オールイン SB ${a}`,
    allInBb: (a) => `オールイン BB ${a}`,
  },
  errors: {
    staleTurn: 'テーブル状態が更新されました。もう一度操作してください',
    notYourTurn: 'あなたのターンではありません',
    alreadySeated: 'すでに着席しています',
    tableFull: 'テーブルは満席です',
    notSeated: '着席していません',
    handInProgress: 'ハンドが進行中です',
    needTwoPlayers: 'チップを持つプレイヤーが2人以上必要です',
    cannotCheck: 'ベットに対してチェックできません',
    nothingToCall: 'コール不要です。チェックしてください',
    raiseLocked: 'ショートオールイン後のためレイズ不可です',
    invalidRaise: 'レイズ額が有効範囲外です',
    rebuyOnlyAtZero: 'スタックが0のときのみリバイできます',
    generic: (raw) => raw,
  },
};

const KO: PokerMessages = {
  title: '텍사스 홀덤',
  tableWatermark: '노리밋 텍사스 홀덤',
  handNumber: (n) => `핸드 #${n}`,
  seatedCount: (s, m) => `착석 ${s}/${m}`,
  potLabel: (a) => `팟 ${a}`,
  mainPot: (a) => `메인 ${a}`,
  sidePot: (i, a) => `사이드${i} ${a}`,
  connecting: '포커 테이블에 연결 중…',
  spectating: (d) => `관전 중 · ${d}`,
  tableFull: '만석',
  waitingMorePlayers: '최소 2명의 플레이어가 착석해야 합니다',
  readyToDeal: '딜링 준비 완료',
  handComplete: '핸드 종료 — 다음 핸드 준비됨',
  waitingForActor: (name, isAgent) => `${name}${isAgent ? ' (AI)' : ''} 차례 대기 중…`,
  agentTag: 'AI',
  humanTag: '사람',
  youTag: '나',
  thinking: '고민 중…',
  sitSeat: (n) => `앉기 · #${n}`,
  openSeat: (n) => `빈자리 #${n}`,
  sitDown: (s) => `앉기 (${s})`,
  standUp: '일어나기',
  rebuy: (s) => `리바이 ${s}`,
  dealFirstHand: '첫 핸드 시작',
  dealNextHand: '다음 핸드',
  fold: '폴드',
  check: '체크',
  call: (a) => `콜 ${a}`,
  bet: (a) => `벳 ${a}`,
  raise: (a) => `레이즈 ${a}`,
  allIn: '올인',
  minPreset: '최소',
  halfPotPreset: '½ 팟',
  potPreset: '팟',
  dragChips: '칩 드래그',
  dropOnFelt: '테이블에 놓아 베팅',
  wonPot: (name, a) => `${name} ${a} 획득`,
  splitPot: (name, extra, a) => `스플릿 팟 · ${name} 외 ${extra}명 각 ${a} 획득`,
  allOpponentsFolded: '모든 상대 폴드',
  showdownFallback: '쇼다운',
  phases: {
    waiting: '대기실',
    preflop: '프리플랍',
    flop: '플랍',
    turn: '턴',
    river: '리버',
    showdown: '쇼다운',
  },
  handCategories: {
    royal_flush: '로열 플러시',
    straight_flush: '스트레이트 플러시',
    four_of_a_kind: '포카드',
    full_house: '풀하우스',
    flush: '플러시',
    straight: '스트레이트',
    three_of_a_kind: '트리플',
    two_pair: '투페어',
    one_pair: '원페어',
    high_card: '하이카드',
  },
  actions: {
    fold: '폴드',
    check: '체크',
    call: (a) => `콜 ${a}`,
    bet: (a) => `벳 ${a}`,
    raise: (a) => `레이즈 ${a}`,
    allIn: (a) => `올인 ${a}`,
    sb: (a) => `SB ${a}`,
    bb: (a) => `BB ${a}`,
    allInSb: (a) => `올인 SB ${a}`,
    allInBb: (a) => `올인 BB ${a}`,
  },
  errors: {
    staleTurn: '테이블 상태가 변경되었습니다. 다시 선택해 주세요',
    notYourTurn: '당신의 차례가 아닙니다',
    alreadySeated: '이미 착석해 있습니다',
    tableFull: '테이블이 가득 찼습니다',
    notSeated: '착석하지 않았습니다',
    handInProgress: '이미 핸드가 진행 중입니다',
    needTwoPlayers: '칩을 가진 플레이어가 최소 2명 필요합니다',
    cannotCheck: '베팅에 직면하여 체크할 수 없습니다',
    nothingToCall: '콜할 금액이 없습니다. 체크하세요',
    raiseLocked: '숏 올인 이후에는 레이즈할 수 없습니다',
    invalidRaise: '레이즈 금액이 허용 범위를 벗어났습니다',
    rebuyOnlyAtZero: '스택이 0일 때만 리바이할 수 있습니다',
    generic: (raw) => raw,
  },
};

const ES: PokerMessages = {
  title: "Texas Hold'em",
  tableWatermark: "TEXAS HOLD'EM SIN LÍMITE",
  handNumber: (n) => `Mano #${n}`,
  seatedCount: (s, m) => `${s}/${m} Sentados`,
  potLabel: (a) => `BOTE ${a}`,
  mainPot: (a) => `Principal ${a}`,
  sidePot: (i, a) => `Lateral ${i} ${a}`,
  connecting: 'Conectando a la mesa…',
  spectating: (d) => `Espectador · ${d}`,
  tableFull: 'Mesa llena',
  waitingMorePlayers: 'Esperando al menos 2 jugadores sentados',
  readyToDeal: 'Listo para repartir',
  handComplete: 'Mano terminada — listo para la siguiente',
  waitingForActor: (name, isAgent) => `Esperando a ${name}${isAgent ? ' (IA)' : ''}…`,
  agentTag: 'IA',
  humanTag: 'HUMANO',
  youTag: 'TÚ',
  thinking: 'Pensando…',
  sitSeat: (n) => `Sentarse · #${n}`,
  openSeat: (n) => `Libre #${n}`,
  sitDown: (s) => `Sentarse (${s})`,
  standUp: 'Levantarse',
  rebuy: (s) => `Recomprar ${s}`,
  dealFirstHand: 'Repartir primera mano',
  dealNextHand: 'Siguiente mano',
  fold: 'Retirarse',
  check: 'Pasar',
  call: (a) => `Igualar ${a}`,
  bet: (a) => `Apostar ${a}`,
  raise: (a) => `Subir a ${a}`,
  allIn: 'All-In',
  minPreset: 'Mín',
  halfPotPreset: '½ Bote',
  potPreset: 'Bote',
  dragChips: 'Arrastrar fichas',
  dropOnFelt: 'Soltar en tapete',
  wonPot: (name, a) => `${name} ganó ${a}`,
  splitPot: (name, extra, a) => `Bote dividido · ${name} +${extra} ganaron ${a}`,
  allOpponentsFolded: 'Todos los rivales se retiraron',
  showdownFallback: 'Showdown',
  phases: {
    waiting: 'SALA',
    preflop: 'PRE-FLOP',
    flop: 'FLOP',
    turn: 'TURN',
    river: 'RIVER',
    showdown: 'SHOWDOWN',
  },
  handCategories: {
    royal_flush: 'Escalera Real',
    straight_flush: 'Escalera de Color',
    four_of_a_kind: 'Póker',
    full_house: 'Full House',
    flush: 'Color',
    straight: 'Escalera',
    three_of_a_kind: 'Trío',
    two_pair: 'Doble Pareja',
    one_pair: 'Pareja',
    high_card: 'Carta Alta',
  },
  actions: {
    fold: 'Retirado',
    check: 'Pasó',
    call: (a) => `Igualó ${a}`,
    bet: (a) => `Apostó ${a}`,
    raise: (a) => `Subió ${a}`,
    allIn: (a) => `All-In ${a}`,
    sb: (a) => `SB ${a}`,
    bb: (a) => `BB ${a}`,
    allInSb: (a) => `All-In SB ${a}`,
    allInBb: (a) => `All-In BB ${a}`,
  },
  errors: {
    staleTurn: 'La mesa se actualizó — actúa de nuevo',
    notYourTurn: 'No es tu turno',
    alreadySeated: 'Ya estás sentado en la mesa',
    tableFull: 'La mesa está llena',
    notSeated: 'No estás sentado en la mesa',
    handInProgress: 'Ya hay una mano en curso',
    needTwoPlayers: 'Se necesitan al menos 2 jugadores con fichas',
    cannotCheck: 'No puedes pasar ante una apuesta',
    nothingToCall: 'Nada que igualar — usa pasar',
    raiseLocked: 'Subida bloqueada tras all-in incompleto',
    invalidRaise: 'La subida está fuera del rango permitido',
    rebuyOnlyAtZero: 'Solo puedes recomprar con 0 fichas',
    generic: (raw) => raw,
  },
};

const FR: PokerMessages = {
  title: "Texas Hold'em",
  tableWatermark: "TEXAS HOLD'EM NO-LIMIT",
  handNumber: (n) => `Main #${n}`,
  seatedCount: (s, m) => `${s}/${m} Assis`,
  potLabel: (a) => `POT ${a}`,
  mainPot: (a) => `Principal ${a}`,
  sidePot: (i, a) => `Annexe ${i} ${a}`,
  connecting: 'Connexion à la table…',
  spectating: (d) => `Spectateur · ${d}`,
  tableFull: 'Table complète',
  waitingMorePlayers: 'Au moins 2 joueurs assis requis',
  readyToDeal: 'Prêt à distribuer',
  handComplete: 'Main terminée — prêt pour la suivante',
  waitingForActor: (name, isAgent) => `En attente de ${name}${isAgent ? ' (IA)' : ''}…`,
  agentTag: 'IA',
  humanTag: 'HUMAIN',
  youTag: 'VOUS',
  thinking: 'Réflexion…',
  sitSeat: (n) => `S'asseoir · #${n}`,
  openSeat: (n) => `Libre #${n}`,
  sitDown: (s) => `S'asseoir (${s})`,
  standUp: 'Se lever',
  rebuy: (s) => `Recaver ${s}`,
  dealFirstHand: 'Distribuer la 1re main',
  dealNextHand: 'Main suivante',
  fold: 'Se coucher',
  check: 'Parole',
  call: (a) => `Suivre ${a}`,
  bet: (a) => `Miser ${a}`,
  raise: (a) => `Relancer ${a}`,
  allIn: 'Tapis',
  minPreset: 'Min',
  halfPotPreset: '½ Pot',
  potPreset: 'Pot',
  dragChips: 'Glisser jetons',
  dropOnFelt: 'Déposer sur le tapis',
  wonPot: (name, a) => `${name} remporte ${a}`,
  splitPot: (name, extra, a) => `Pot partagé · ${name} +${extra} gagnent ${a}`,
  allOpponentsFolded: 'Tous les adversaires se sont couchés',
  showdownFallback: 'Abattage',
  phases: {
    waiting: 'SALON',
    preflop: 'PRÉ-FLOP',
    flop: 'FLOP',
    turn: 'TURN',
    river: 'RIVER',
    showdown: 'ABATTAGE',
  },
  handCategories: {
    royal_flush: 'Quinte Flush Royale',
    straight_flush: 'Quinte Flush',
    four_of_a_kind: 'Carré',
    full_house: 'Full',
    flush: 'Couleur',
    straight: 'Quinte',
    three_of_a_kind: 'Brelan',
    two_pair: 'Double Paire',
    one_pair: 'Paire',
    high_card: 'Carte Haute',
  },
  actions: {
    fold: 'Couché',
    check: 'Parole',
    call: (a) => `Suit ${a}`,
    bet: (a) => `Mise ${a}`,
    raise: (a) => `Relance ${a}`,
    allIn: (a) => `Tapis ${a}`,
    sb: (a) => `SB ${a}`,
    bb: (a) => `BB ${a}`,
    allInSb: (a) => `Tapis SB ${a}`,
    allInBb: (a) => `Tapis BB ${a}`,
  },
  errors: {
    staleTurn: 'Table mise à jour — veuillez rejouer',
    notYourTurn: "Ce n'est pas votre tour",
    alreadySeated: 'Vous êtes déjà assis',
    tableFull: 'La table est complète',
    notSeated: "Vous n'êtes pas assis",
    handInProgress: 'Une main est déjà en cours',
    needTwoPlayers: 'Au moins 2 joueurs avec des jetons requis',
    cannotCheck: 'Impossible de faire parole face à une mise',
    nothingToCall: 'Rien à suivre — faites parole',
    raiseLocked: 'Relance verrouillée après un tapis incomplet',
    invalidRaise: 'Montant de relance hors limites',
    rebuyOnlyAtZero: 'Recave uniquement avec 0 jeton',
    generic: (raw) => raw,
  },
};

const DE: PokerMessages = {
  title: "Texas Hold'em",
  tableWatermark: "NO-LIMIT TEXAS HOLD'EM",
  handNumber: (n) => `Hand #${n}`,
  seatedCount: (s, m) => `${s}/${m} am Tisch`,
  potLabel: (a) => `POT ${a}`,
  mainPot: (a) => `Haupt ${a}`,
  sidePot: (i, a) => `Neben ${i} ${a}`,
  connecting: 'Verbinde mit Pokertisch…',
  spectating: (d) => `Zuschauer · ${d}`,
  tableFull: 'Tisch voll',
  waitingMorePlayers: 'Mindestens 2 sitzende Spieler erforderlich',
  readyToDeal: 'Bereit zum Geben',
  handComplete: 'Hand beendet — bereit für nächste Runde',
  waitingForActor: (name, isAgent) => `Warte auf ${name}${isAgent ? ' (KI)' : ''}…`,
  agentTag: 'KI',
  humanTag: 'MENSCH',
  youTag: 'DU',
  thinking: 'Überlegt…',
  sitSeat: (n) => `Setzen · #${n}`,
  openSeat: (n) => `Frei #${n}`,
  sitDown: (s) => `Setzen (${s})`,
  standUp: 'Aufstehen',
  rebuy: (s) => `Rebuy ${s}`,
  dealFirstHand: 'Erste Hand geben',
  dealNextHand: 'Nächste Hand',
  fold: 'Fold',
  check: 'Check',
  call: (a) => `Call ${a}`,
  bet: (a) => `Bet ${a}`,
  raise: (a) => `Raise ${a}`,
  allIn: 'All-In',
  minPreset: 'Min',
  halfPotPreset: '½ Pot',
  potPreset: 'Pot',
  dragChips: 'Chips ziehen',
  dropOnFelt: 'Auf Tisch ablegen',
  wonPot: (name, a) => `${name} gewinnt ${a}`,
  splitPot: (name, extra, a) => `Split Pot · ${name} +${extra} gewinnen ${a}`,
  allOpponentsFolded: 'Alle Gegner haben gepasst',
  showdownFallback: 'Showdown',
  phases: {
    waiting: 'LOBBY',
    preflop: 'PRE-FLOP',
    flop: 'FLOP',
    turn: 'TURN',
    river: 'RIVER',
    showdown: 'SHOWDOWN',
  },
  handCategories: {
    royal_flush: 'Royal Flush',
    straight_flush: 'Straight Flush',
    four_of_a_kind: 'Vierling',
    full_house: 'Full House',
    flush: 'Flush',
    straight: 'Straße',
    three_of_a_kind: 'Drilling',
    two_pair: 'Zwei Paare',
    one_pair: 'Ein Paar',
    high_card: 'Höchste Karte',
  },
  actions: {
    fold: 'Fold',
    check: 'Check',
    call: (a) => `Call ${a}`,
    bet: (a) => `Bet ${a}`,
    raise: (a) => `Raise ${a}`,
    allIn: (a) => `All-In ${a}`,
    sb: (a) => `SB ${a}`,
    bb: (a) => `BB ${a}`,
    allInSb: (a) => `All-In SB ${a}`,
    allInBb: (a) => `All-In BB ${a}`,
  },
  errors: {
    staleTurn: 'Tisch aktualisiert — bitte erneut handeln',
    notYourTurn: 'Du bist nicht am Zug',
    alreadySeated: 'Du sitzt bereits am Tisch',
    tableFull: 'Der Tisch ist voll',
    notSeated: 'Du sitzt nicht am Tisch',
    handInProgress: 'Eine Hand läuft bereits',
    needTwoPlayers: 'Mindestens 2 Spieler mit Chips erforderlich',
    cannotCheck: 'Check bei Einsatz nicht möglich',
    nothingToCall: 'Nichts zu callen — stattdessen checken',
    raiseLocked: 'Raise nach kurzem All-In gesperrt',
    invalidRaise: 'Raise-Betrag außerhalb des erlaubten Bereichs',
    rebuyOnlyAtZero: 'Rebuy nur bei 0 Chips möglich',
    generic: (raw) => raw,
  },
};

const PT_BR: PokerMessages = {
  title: "Texas Hold'em",
  tableWatermark: "TEXAS HOLD'EM NO-LIMIT",
  handNumber: (n) => `Mão #${n}`,
  seatedCount: (s, m) => `${s}/${m} Sentados`,
  potLabel: (a) => `POTE ${a}`,
  mainPot: (a) => `Principal ${a}`,
  sidePot: (i, a) => `Lateral ${i} ${a}`,
  connecting: 'Conectando à mesa…',
  spectating: (d) => `Assistindo · ${d}`,
  tableFull: 'Mesa cheia',
  waitingMorePlayers: 'Aguardando pelo menos 2 jogadores sentados',
  readyToDeal: 'Pronto para distribuir',
  handComplete: 'Mão encerrada — pronto para a próxima',
  waitingForActor: (name, isAgent) => `Aguardando ${name}${isAgent ? ' (IA)' : ''}…`,
  agentTag: 'IA',
  humanTag: 'HUMANO',
  youTag: 'VOCÊ',
  thinking: 'Pensando…',
  sitSeat: (n) => `Sentar · #${n}`,
  openSeat: (n) => `Livre #${n}`,
  sitDown: (s) => `Sentar (${s})`,
  standUp: 'Levantar',
  rebuy: (s) => `Rebuy ${s}`,
  dealFirstHand: 'Dar primeira mão',
  dealNextHand: 'Próxima mão',
  fold: 'Desistir',
  check: 'Mesa',
  call: (a) => `Pagar ${a}`,
  bet: (a) => `Apostar ${a}`,
  raise: (a) => `Aumentar ${a}`,
  allIn: 'All-In',
  minPreset: 'Mín',
  halfPotPreset: '½ Pote',
  potPreset: 'Pote',
  dragChips: 'Arrastar fichas',
  dropOnFelt: 'Soltar na mesa',
  wonPot: (name, a) => `${name} venceu ${a}`,
  splitPot: (name, extra, a) => `Pote dividido · ${name} +${extra} venceram ${a}`,
  allOpponentsFolded: 'Todos os oponentes desistiram',
  showdownFallback: 'Showdown',
  phases: {
    waiting: 'SALA',
    preflop: 'PRÉ-FLOP',
    flop: 'FLOP',
    turn: 'TURN',
    river: 'RIVER',
    showdown: 'SHOWDOWN',
  },
  handCategories: {
    royal_flush: 'Royal Flush',
    straight_flush: 'Straight Flush',
    four_of_a_kind: 'Quadra',
    full_house: 'Full House',
    flush: 'Flush',
    straight: 'Sequência',
    three_of_a_kind: 'Trinca',
    two_pair: 'Dois Pares',
    one_pair: 'Um Par',
    high_card: 'Carta Alta',
  },
  actions: {
    fold: 'Desistiu',
    check: 'Mesa',
    call: (a) => `Pagou ${a}`,
    bet: (a) => `Apostou ${a}`,
    raise: (a) => `Aumentou ${a}`,
    allIn: (a) => `All-In ${a}`,
    sb: (a) => `SB ${a}`,
    bb: (a) => `BB ${a}`,
    allInSb: (a) => `All-In SB ${a}`,
    allInBb: (a) => `All-In BB ${a}`,
  },
  errors: {
    staleTurn: 'A mesa foi atualizada — tente novamente',
    notYourTurn: 'Não é a sua vez',
    alreadySeated: 'Você já está sentado',
    tableFull: 'A mesa está cheia',
    notSeated: 'Você não está sentado',
    handInProgress: 'Uma mão já está em andamento',
    needTwoPlayers: 'São necessários pelo menos 2 jogadores com fichas',
    cannotCheck: 'Não é possível dar mesa enfrentando aposta',
    nothingToCall: 'Nada para pagar — dê mesa',
    raiseLocked: 'Aumento bloqueado após all-in curto',
    invalidRaise: 'Valor de aumento fora do intervalo permitido',
    rebuyOnlyAtZero: 'Rebuy disponível apenas com 0 fichas',
    generic: (raw) => raw,
  },
};

const RU: PokerMessages = {
  title: 'Техасский холдем',
  tableWatermark: 'БЕЗЛИМИТНЫЙ ТЕХАССКИЙ ХОЛДЕМ',
  handNumber: (n) => `Раздача #${n}`,
  seatedCount: (s, m) => `За столом ${s}/${m}`,
  potLabel: (a) => `БАНК ${a}`,
  mainPot: (a) => `Основной ${a}`,
  sidePot: (i, a) => `Побочный ${i} ${a}`,
  connecting: 'Подключение к столу…',
  spectating: (d) => `Наблюдение · ${d}`,
  tableFull: 'Стол полон',
  waitingMorePlayers: 'Нужно минимум 2 игрока за столом',
  readyToDeal: 'Готово к раздаче',
  handComplete: 'Раздача завершена — можно раздавать дальше',
  waitingForActor: (name, isAgent) => `Ход игрока ${name}${isAgent ? ' (ИИ)' : ''}…`,
  agentTag: 'ИИ',
  humanTag: 'ИГРОК',
  youTag: 'ВЫ',
  thinking: 'Думает…',
  sitSeat: (n) => `Сесть · #${n}`,
  openSeat: (n) => `Свободно #${n}`,
  sitDown: (s) => `Сесть (${s})`,
  standUp: 'Встать',
  rebuy: (s) => `Докупить ${s}`,
  dealFirstHand: 'Первая раздача',
  dealNextHand: 'Следующая раздача',
  fold: 'Фолд',
  check: 'Чек',
  call: (a) => `Колл ${a}`,
  bet: (a) => `Бет ${a}`,
  raise: (a) => `Рейз ${a}`,
  allIn: 'Олл-ин',
  minPreset: 'Мин',
  halfPotPreset: '½ банка',
  potPreset: 'Банк',
  dragChips: 'Тянуть фишки',
  dropOnFelt: 'Отпустите на столе',
  wonPot: (name, a) => `${name} выиграл ${a}`,
  splitPot: (name, extra, a) => `Делёж банка · ${name} +${extra} выиграли ${a}`,
  allOpponentsFolded: 'Все соперники сбросили карты',
  showdownFallback: 'Вскрытие',
  phases: {
    waiting: 'ЛОББИ',
    preflop: 'ПРЕФЛОП',
    flop: 'ФЛОП',
    turn: 'ТЁРН',
    river: 'РИВЕР',
    showdown: 'ВСКРЫТИЕ',
  },
  handCategories: {
    royal_flush: 'Роял-флеш',
    straight_flush: 'Стрит-флеш',
    four_of_a_kind: 'Каре',
    full_house: 'Фулл-хаус',
    flush: 'Флеш',
    straight: 'Стрит',
    three_of_a_kind: 'Сет',
    two_pair: 'Две пары',
    one_pair: 'Пара',
    high_card: 'Старшая карта',
  },
  actions: {
    fold: 'Фолд',
    check: 'Чек',
    call: (a) => `Колл ${a}`,
    bet: (a) => `Бет ${a}`,
    raise: (a) => `Рейз ${a}`,
    allIn: (a) => `Олл-ин ${a}`,
    sb: (a) => `МБ ${a}`,
    bb: (a) => `ББ ${a}`,
    allInSb: (a) => `Олл-ин МБ ${a}`,
    allInBb: (a) => `Олл-ин ББ ${a}`,
  },
  errors: {
    staleTurn: 'Состояние стола обновилось — повторите ход',
    notYourTurn: 'Сейчас не ваш ход',
    alreadySeated: 'Вы уже за столом',
    tableFull: 'За столом нет мест',
    notSeated: 'Вы не сидите за столом',
    handInProgress: 'Раздача уже идёт',
    needTwoPlayers: 'Нужно минимум 2 игрока с фишками',
    cannotCheck: 'Нельзя сделать чек против ставки',
    nothingToCall: 'Нечего коллировать — сделайте чек',
    raiseLocked: 'Рейз заблокирован после неполного олл-ина',
    invalidRaise: 'Сумма рейза вне допустимого диапазона',
    rebuyOnlyAtZero: 'Докупка доступна только при нулевом стеке',
    generic: (raw) => raw,
  },
};

const IT: PokerMessages = {
  title: "Texas Hold'em",
  tableWatermark: "TEXAS HOLD'EM NO-LIMIT",
  handNumber: (n) => `Mano #${n}`,
  seatedCount: (s, m) => `${s}/${m} Seduti`,
  potLabel: (a) => `PIATTO ${a}`,
  mainPot: (a) => `Principale ${a}`,
  sidePot: (i, a) => `Laterale ${i} ${a}`,
  connecting: 'Connessione al tavolo…',
  spectating: (d) => `Spettatore · ${d}`,
  tableFull: 'Tavolo pieno',
  waitingMorePlayers: 'Servono almeno 2 giocatori seduti',
  readyToDeal: 'Pronto a distribuire',
  handComplete: 'Mano conclusa — pronto per la prossima',
  waitingForActor: (name, isAgent) => `In attesa di ${name}${isAgent ? ' (IA)' : ''}…`,
  agentTag: 'IA',
  humanTag: 'UMANO',
  youTag: 'TU',
  thinking: 'Sta pensando…',
  sitSeat: (n) => `Siediti · #${n}`,
  openSeat: (n) => `Libero #${n}`,
  sitDown: (s) => `Siediti (${s})`,
  standUp: 'Alzati',
  rebuy: (s) => `Ricarica ${s}`,
  dealFirstHand: 'Distribuisci prima mano',
  dealNextHand: 'Prossima mano',
  fold: 'Fold',
  check: 'Check',
  call: (a) => `Call ${a}`,
  bet: (a) => `Punta ${a}`,
  raise: (a) => `Rilancia ${a}`,
  allIn: 'All-In',
  minPreset: 'Min',
  halfPotPreset: '½ Piatto',
  potPreset: 'Piatto',
  dragChips: 'Trascina fiche',
  dropOnFelt: 'Rilascia sul tavolo',
  wonPot: (name, a) => `${name} vince ${a}`,
  splitPot: (name, extra, a) => `Piatto diviso · ${name} +${extra} vincono ${a}`,
  allOpponentsFolded: 'Tutti gli avversari hanno lasciato',
  showdownFallback: 'Showdown',
  phases: {
    waiting: 'LOBBY',
    preflop: 'PRE-FLOP',
    flop: 'FLOP',
    turn: 'TURN',
    river: 'RIVER',
    showdown: 'SHOWDOWN',
  },
  handCategories: {
    royal_flush: 'Scala Reale',
    straight_flush: 'Scala Colore',
    four_of_a_kind: 'Poker',
    full_house: 'Full',
    flush: 'Colore',
    straight: 'Scala',
    three_of_a_kind: 'Tris',
    two_pair: 'Doppia Coppia',
    one_pair: 'Coppia',
    high_card: 'Carta Alta',
  },
  actions: {
    fold: 'Fold',
    check: 'Check',
    call: (a) => `Call ${a}`,
    bet: (a) => `Punta ${a}`,
    raise: (a) => `Rilancia ${a}`,
    allIn: (a) => `All-In ${a}`,
    sb: (a) => `SB ${a}`,
    bb: (a) => `BB ${a}`,
    allInSb: (a) => `All-In SB ${a}`,
    allInBb: (a) => `All-In BB ${a}`,
  },
  errors: {
    staleTurn: 'Tavolo aggiornato — ripeti la scelta',
    notYourTurn: 'Non è il tuo turno',
    alreadySeated: 'Sei già seduto al tavolo',
    tableFull: 'Il tavolo è pieno',
    notSeated: 'Non sei seduto al tavolo',
    handInProgress: 'Una mano è già in corso',
    needTwoPlayers: 'Servono almeno 2 giocatori con fiche',
    cannotCheck: 'Non puoi fare check di fronte a una puntata',
    nothingToCall: 'Nulla da chiamare — fai check',
    raiseLocked: 'Rilancio bloccato dopo all-in corto',
    invalidRaise: 'Importo di rilancio fuori intervallo',
    rebuyOnlyAtZero: 'Ricarica disponibile solo con 0 fiche',
    generic: (raw) => raw,
  },
};

export const POKER_MESSAGES: Record<SupportedLocale, PokerMessages> = {
  en: EN,
  'zh-CN': ZH_CN,
  'zh-TW': ZH_TW,
  'zh-HK': ZH_HK,
  ja: JA,
  ko: KO,
  es: ES,
  fr: FR,
  de: DE,
  'pt-BR': PT_BR,
  ru: RU,
  it: IT,
};

export function getMessages(locale: SupportedLocale): PokerMessages {
  return POKER_MESSAGES[locale] ?? EN;
}

export function formatHandCategory(
  categoryName: string,
  locale: SupportedLocale,
  fallbackLabel?: string,
): string {
  const msgs = getMessages(locale);
  const map = msgs.handCategories as Record<string, string | undefined>;
  return map[categoryName] ?? fallbackLabel ?? categoryName;
}

export function formatSeatAction(rawAction: string | null, locale: SupportedLocale): string {
  if (!rawAction) return '';
  const msgs = getMessages(locale);
  if (rawAction === 'Fold') return msgs.actions.fold;
  if (rawAction === 'Check') return msgs.actions.check;
  const m = /^(All-In SB|All-In BB|All-In|Call|Bet|Raise|SB|BB)\s+(\d+)$/.exec(rawAction);
  if (!m) return rawAction;
  const amount = '$' + Number(m[2]).toLocaleString();
  switch (m[1]) {
    case 'Call':
      return msgs.actions.call(amount);
    case 'Bet':
      return msgs.actions.bet(amount);
    case 'Raise':
      return msgs.actions.raise(amount);
    case 'All-In':
      return msgs.actions.allIn(amount);
    case 'SB':
      return msgs.actions.sb(amount);
    case 'BB':
      return msgs.actions.bb(amount);
    case 'All-In SB':
      return msgs.actions.allInSb(amount);
    case 'All-In BB':
      return msgs.actions.allInBb(amount);
    default:
      return rawAction;
  }
}

export function formatErrorMessage(rawError: string, locale: SupportedLocale): string {
  const msgs = getMessages(locale);
  const lower = rawError.toLowerCase();
  if (lower.includes('stale_turn') || lower.includes('stale turn')) return msgs.errors.staleTurn;
  if (lower.includes('not your turn')) return msgs.errors.notYourTurn;
  if (lower.includes('already seated')) return msgs.errors.alreadySeated;
  if (lower.includes('table is full')) return msgs.errors.tableFull;
  if (lower.includes('not seated')) return msgs.errors.notSeated;
  if (lower.includes('already in progress')) return msgs.errors.handInProgress;
  if (lower.includes('at least 2')) return msgs.errors.needTwoPlayers;
  if (lower.includes('cannot check')) return msgs.errors.cannotCheck;
  if (lower.includes('nothing to call')) return msgs.errors.nothingToCall;
  if (lower.includes('short all-in') || lower.includes('raising is not allowed')) return msgs.errors.raiseLocked;
  if (lower.includes('out of legal range') || lower.includes('raise amount')) return msgs.errors.invalidRaise;
  if (lower.includes('stack is 0')) return msgs.errors.rebuyOnlyAtZero;
  return msgs.errors.generic(rawError);
}
