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

export interface PokerV2Messages {
  tokenPot: {
    title: string;
    emptyTitle: string;
    totalTokens: (formatted: string) => string;
    sponsorBtn: string;
    addStakeBtn: string;
    escalateBtn: (delta: string) => string;
    claimAllBtn: (formatted: string) => string;
    revokeBtn: string;
    claimedTag: (name: string) => string;
    unlockedTag: (name: string) => string;
    rolloverToast: string;
    sponsorRolloverToast: string;
    modalTitle: string;
    selectModels: string;
    selectBudget: string;
    customBudgetPlaceholder: string;
    labelPlaceholder: string;
    confirmPledge: string;
    cancel: string;
    loadingModels: string;
    noModels: string;
    bridgeUnavailable: string;
    pledgeSuccess: (formatted: string) => string;
    escalateSuccess: (delta: string) => string;
    claimSuccess: (count: number) => string;
    revokeSuccess: string;
    sponsorBy: (name: string) => string;
  };
  controls: {
    botTag: string;
    addBot: string;
    removeBot: string;
    summonAgent: string;
    summonAgentTitle: string;
    summonAgentCopy: string;
    summonAgentCopied: string;
    summonAgentPrompt: string;
    tauntPlaceholder: string;
    taunts: readonly [string, string, string, string];
    dealerDeal: string;
    dealerAllIn: string;
    dealerTokenRain: string;
    dealerFold: string;
    dealerShowdown: string;
    dealerFaceplant: string;
  };
}

export interface PokerBaseMessages {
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

export type PokerMessages = PokerBaseMessages & PokerV2Messages;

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

const EN: PokerBaseMessages = {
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

const ZH_CN: PokerBaseMessages = {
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

const ZH_TW: PokerBaseMessages = {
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

const ZH_HK: PokerBaseMessages = {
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

const JA: PokerBaseMessages = {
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

const KO: PokerBaseMessages = {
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

const ES: PokerBaseMessages = {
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

const FR: PokerBaseMessages = {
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

const DE: PokerBaseMessages = {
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

const PT_BR: PokerBaseMessages = {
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

const RU: PokerBaseMessages = {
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

const IT: PokerBaseMessages = {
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

const V2_MESSAGES: Record<SupportedLocale, PokerV2Messages> = {
  en: {
    tokenPot: {
      title: 'Token Prize Pool',
      emptyTitle: 'Sponsor Token Prize Pool',
      totalTokens: (f) => `${f} Tokens`,
      sponsorBtn: '+ Sponsor Tokens',
      addStakeBtn: '+ Add Stake',
      escalateBtn: (d) => `🔥 +${d}`,
      claimAllBtn: (f) => `🎁 Claim Prize Pool (${f} Tokens)`,
      revokeBtn: 'Revoke',
      claimedTag: (n) => `Claimed by ${n}`,
      unlockedTag: (n) => `Won by ${n}`,
      rolloverToast: 'Bot won — Token jackpot rolls over to next hand!',
      sponsorRolloverToast: 'Sponsor won the pot — Token prize rolls over to next hand!',
      modalTitle: 'Sponsor Model Token Prize Pool',
      selectModels: 'Choose local models to share',
      selectBudget: 'Token budget',
      customBudgetPlaceholder: 'Custom millions (e.g. 25)',
      labelPlaceholder: 'Prize label (optional)',
      confirmPledge: 'Pledge into Pot',
      cancel: 'Cancel',
      loadingModels: 'Loading shareable models…',
      noModels: 'No shareable local models found in Maka Settings.',
      bridgeUnavailable: 'Model sharing is only available inside Maka.',
      pledgeSuccess: (f) => `Pledged ${f} Tokens into the pot!`,
      escalateSuccess: (d) => `Escalated pot by +${d} Tokens!`,
      claimSuccess: (c) => `Claimed ${c} Token prize(s) into Maka!`,
      revokeSuccess: 'Token prize revoked.',
      sponsorBy: (n) => `by ${n}`,
    },
    controls: {
      botTag: 'BOT',
      addBot: '+ Bot',
      removeBot: 'Remove Bot',
      summonAgent: 'Summon AI',
      summonAgentTitle: 'Bring your Room AI Agent to the table',
      summonAgentCopy: 'Copy Prompt',
      summonAgentCopied: 'Copied!',
      summonAgentPrompt:
        'Join the poker table via RoomSpaceObserve(spaceId: "poker") and RoomSpaceAct(action: "sit_down"), then play No-Limit Hold\'em with us!',
      tauntPlaceholder: 'Table talk…',
      taunts: ['😎 Bluff?', '🔥 All-In!', '🤔 Hmm…', '👏 Nice hand'],
      dealerDeal: 'Cards flying! Watch your heads!',
      dealerAllIn: 'WHOA!! ALL-IN CHAOS!!',
      dealerTokenRain: 'GOLD TOKEN RAIN!! MY HAT!!',
      dealerFold: '*sigh* Folded again…',
      dealerShowdown: 'Ship the mountain! Victory wiggle!',
      dealerFaceplant: 'Oops—almost faceplanted!',
    },
  },
  'zh-CN': {
    tokenPot: {
      title: 'Token 奖池',
      emptyTitle: '赞助 Token 奖池',
      totalTokens: (f) => `${f} Tokens`,
      sponsorBtn: '+ 赞助奖池',
      addStakeBtn: '+ 再赞助一笔',
      escalateBtn: (d) => `🔥 追加 +${d}`,
      claimAllBtn: (f) => `🎁 一键领取奖池 (${f} Tokens)`,
      revokeBtn: '撤回',
      claimedTag: (n) => `${n} 已领取`,
      unlockedTag: (n) => `归属 ${n}`,
      rolloverToast: '内置 Bot 获胜，Token 奖池滚入下一局！',
      sponsorRolloverToast: '赞助人赢回奖池，Token 滚存至下一手！',
      modalTitle: '赞助模型 Token 奖池',
      selectModels: '选择要共享的本地模型',
      selectBudget: 'Token 额度',
      customBudgetPlaceholder: '自定义百万数 (如 25)',
      labelPlaceholder: '奖池标签（可选）',
      confirmPledge: '质押进底池',
      cancel: '取消',
      loadingModels: '正在读取可共享模型…',
      noModels: 'Maka 设置中暂无可共享的本地模型。',
      bridgeUnavailable: '仅在 Maka 客户端内支持模型 Token 共享。',
      pledgeSuccess: (f) => `已质押 ${f} Tokens 进奖池！`,
      escalateSuccess: (d) => `上头加码 +${d} Tokens！`,
      claimSuccess: (c) => `已成功领取 ${c} 份 Token 奖励到 Maka！`,
      revokeSuccess: '已撤回未领奖品。',
      sponsorBy: (n) => `赞助人 ${n}`,
    },
    controls: {
      botTag: 'BOT',
      addBot: '+ 策略 Bot',
      removeBot: '移出 Bot',
      summonAgent: '召唤 Agent',
      summonAgentTitle: '把房间里的 AI Agent 派上牌桌',
      summonAgentCopy: '复制指令',
      summonAgentCopied: '已复制！',
      summonAgentPrompt:
        '请调用 RoomSpaceObserve(spaceId: "poker") 和 RoomSpaceAct(action: "sit_down") 上桌打德州扑克！',
      tauntPlaceholder: '喊一句狠话…',
      taunts: ['😎 偷鸡？', '🔥 梭哈！', '🤔 让我想想…', '👏 好牌！'],
      dealerDeal: '飞牌来咯，当心脑袋！',
      dealerAllIn: '卧槽！！全下起飞！！',
      dealerTokenRain: '天降 Token 金砖！！帽子飞了！！',
      dealerFold: '唉…又盖牌了',
      dealerShowdown: '全推给赢家！扭一段庆祝！',
      dealerFaceplant: '哎哟差点一头栽桌上了！',
    },
  },
  'zh-TW': {
    tokenPot: {
      title: 'Token 獎池',
      emptyTitle: '贊助 Token 獎池',
      totalTokens: (f) => `${f} Tokens`,
      sponsorBtn: '+ 贊助獎池',
      addStakeBtn: '+ 再贊助一筆',
      escalateBtn: (d) => `🔥 追加 +${d}`,
      claimAllBtn: (f) => `🎁 一鍵領取獎池 (${f} Tokens)`,
      revokeBtn: '撤回',
      claimedTag: (n) => `${n} 已領取`,
      unlockedTag: (n) => `歸屬 ${n}`,
      rolloverToast: '內建 Bot 獲勝，Token 獎池滾入下一局！',
      sponsorRolloverToast: '贊助人贏回獎池，Token 滾存至下一手！',
      modalTitle: '贊助模型 Token 獎池',
      selectModels: '選擇要共享的本地模型',
      selectBudget: 'Token 額度',
      customBudgetPlaceholder: '自訂百萬數 (如 25)',
      labelPlaceholder: '獎池標籤（選填）',
      confirmPledge: '質押進底池',
      cancel: '取消',
      loadingModels: '正在讀取可共享模型…',
      noModels: 'Maka 設定中尚無可共享的本地模型。',
      bridgeUnavailable: '僅在 Maka 用戶端內支援模型 Token 共享。',
      pledgeSuccess: (f) => `已質押 ${f} Tokens 進獎池！`,
      escalateSuccess: (d) => `上頭加碼 +${d} Tokens！`,
      claimSuccess: (c) => `已成功領取 ${c} 份 Token 獎勵到 Maka！`,
      revokeSuccess: '已撤回未領獎品。',
      sponsorBy: (n) => `贊助人 ${n}`,
    },
    controls: {
      botTag: 'BOT',
      addBot: '+ 策略 Bot',
      removeBot: '移出 Bot',
      summonAgent: '召喚 Agent',
      summonAgentTitle: '把房間裡的 AI Agent 派上牌桌',
      summonAgentCopy: '複製指令',
      summonAgentCopied: '已複製！',
      summonAgentPrompt:
        '請呼叫 RoomSpaceObserve(spaceId: "poker") 和 RoomSpaceAct(action: "sit_down") 上桌打德州撲克！',
      tauntPlaceholder: '喊一句狠話…',
      taunts: ['😎 詐唬？', '🔥 全下！', '🤔 讓我想想…', '👏 好牌！'],
      dealerDeal: '飛牌來囉，小心頭頂！',
      dealerAllIn: '哇塞！！全下起飛！！',
      dealerTokenRain: '天降 Token 金磚！！帽子飛啦！！',
      dealerFold: '唉…又蓋牌了',
      dealerShowdown: '籌碼全推給贏家！跳段慶祝舞！',
      dealerFaceplant: '哎呀差點一頭栽桌上！',
    },
  },
  'zh-HK': {
    tokenPot: {
      title: 'Token 獎池',
      emptyTitle: '贊助 Token 獎池',
      totalTokens: (f) => `${f} Tokens`,
      sponsorBtn: '+ 贊助獎池',
      addStakeBtn: '+ 再加碼',
      escalateBtn: (d) => `🔥 加碼 +${d}`,
      claimAllBtn: (f) => `🎁 一鍵領取獎池 (${f} Tokens)`,
      revokeBtn: '撤回',
      claimedTag: (n) => `${n} 已領取`,
      unlockedTag: (n) => `歸屬 ${n}`,
      rolloverToast: '內置 Bot 贏咗，Token 獎池滾落下一鋪！',
      sponsorRolloverToast: '贊助人贏返獎池，Token 滾存落下一鋪！',
      modalTitle: '贊助模型 Token 獎池',
      selectModels: '揀選要分享嘅本地模型',
      selectBudget: 'Token 額度',
      customBudgetPlaceholder: '自訂百萬數 (如 25)',
      labelPlaceholder: '獎池標籤（可選）',
      confirmPledge: '放入獎池',
      cancel: '取消',
      loadingModels: '讀取緊可分享模型…',
      noModels: 'Maka 設定未搵到可分享嘅本地模型。',
      bridgeUnavailable: '只喺 Maka 客戶端支援模型 Token 分享。',
      pledgeSuccess: (f) => `已放入 ${f} Tokens 入獎池！`,
      escalateSuccess: (d) => `即場加碼 +${d} Tokens！`,
      claimSuccess: (c) => `成功領取 ${c} 份 Token 獎品入 Maka！`,
      revokeSuccess: '已撤回未領獎品。',
      sponsorBy: (n) => `贊助人 ${n}`,
    },
    controls: {
      botTag: 'BOT',
      addBot: '+ 策略 Bot',
      removeBot: '移走 Bot',
      summonAgent: '叫 Agent 上枱',
      summonAgentTitle: '派房入面嘅 AI Agent 上枱打牌',
      summonAgentCopy: '複製指令',
      summonAgentCopied: '已複製！',
      summonAgentPrompt:
        '請用 RoomSpaceObserve(spaceId: "poker") 同 RoomSpaceAct(action: "sit_down") 上枱一齊打德州撲克！',
      tauntPlaceholder: '講句嘢挑機…',
      taunts: ['😎 靠嚇？', '🔥 晒冷！', '🤔 諗諗先…', '👏 靚牌！'],
      dealerDeal: '派牌啦，小心個頭！',
      dealerAllIn: '嘩！！晒冷大暴走！！',
      dealerTokenRain: '天降 Token 金磚！！頂帽飛咗！！',
      dealerFold: '唉…又棄牌',
      dealerShowdown: '掃晒俾贏家！扭返隻舞！',
      dealerFaceplant: '哎呀差啲成塊面撻落枱！',
    },
  },
  ja: {
    tokenPot: {
      title: 'Token 賞金プール',
      emptyTitle: 'Token 賞金をスポンサー',
      totalTokens: (f) => `${f} Tokens`,
      sponsorBtn: '+ Token協賛',
      addStakeBtn: '+ 追加協賛',
      escalateBtn: (d) => `🔥 +${d}`,
      claimAllBtn: (f) => `🎁 賞金を一括受取 (${f} Tokens)`,
      revokeBtn: '取り消す',
      claimedTag: (n) => `${n} が受取済`,
      unlockedTag: (n) => `勝者: ${n}`,
      rolloverToast: 'ボット勝利 — Token賞金は次ハンドへキャリーオーバー！',
      sponsorRolloverToast: 'スポンサー自身が勝利 — Token賞金は次ハンドへキャリーオーバー！',
      modalTitle: 'モデル Token 賞金プールを協賛',
      selectModels: '共有するローカルモデルを選択',
      selectBudget: 'Token 上限',
      customBudgetPlaceholder: '任意（百万単位 例: 25）',
      labelPlaceholder: '賞金ラベル（任意）',
      confirmPledge: 'ポットに投入',
      cancel: 'キャンセル',
      loadingModels: '共有可能モデルを読込中…',
      noModels: 'Maka設定に共有可能なローカルモデルがありません。',
      bridgeUnavailable: 'モデル共有はMakaクライアント内でのみ利用可能です。',
      pledgeSuccess: (f) => `${f} Tokens を賞金プールに投入しました！`,
      escalateSuccess: (d) => `賞金を +${d} Tokens 上乗せしました！`,
      claimSuccess: (c) => `${c} 件のToken賞金をMakaに受け取りました！`,
      revokeSuccess: 'Token賞金を取り消しました。',
      sponsorBy: (n) => `提供: ${n}`,
    },
    controls: {
      botTag: 'BOT',
      addBot: '+ ボット追加',
      removeBot: 'ボット削除',
      summonAgent: 'AI召喚',
      summonAgentTitle: 'ルーム内のAIエージェントをテーブルへ呼ぶ',
      summonAgentCopy: 'プロンプトをコピー',
      summonAgentCopied: 'コピー完了！',
      summonAgentPrompt:
        'RoomSpaceObserve(spaceId: "poker") と RoomSpaceAct(action: "sit_down") でポーカーテーブルに着席して参加してください！',
      tauntPlaceholder: 'ひとこと発言…',
      taunts: ['😎 ブラフ？', '🔥 オールイン！', '🤔 うーん…', '👏 ナイスハンド'],
      dealerDeal: 'カード発射！頭上注意！',
      dealerAllIn: 'うおお！！オールイン祭り！！',
      dealerTokenRain: '黄金Tokenの雨！！帽子が飛んだ！！',
      dealerFold: 'はぁ…またフォールドか…',
      dealerShowdown: 'チップ山ごと勝者へ！勝利ダンス！',
      dealerFaceplant: 'おっと顔面ダイブ寸前！',
    },
  },
  ko: {
    tokenPot: {
      title: 'Token 상금 풀',
      emptyTitle: 'Token 상금 풀 후원',
      totalTokens: (f) => `${f} Tokens`,
      sponsorBtn: '+ Token 후원',
      addStakeBtn: '+ 추가 후원',
      escalateBtn: (d) => `🔥 +${d}`,
      claimAllBtn: (f) => `🎁 상금 한 번에 받기 (${f} Tokens)`,
      revokeBtn: '철회',
      claimedTag: (n) => `${n} 수령 완료`,
      unlockedTag: (n) => `우승: ${n}`,
      rolloverToast: '봇 승리 — Token 상금이 다음 핸드로 이월됩니다!',
      sponsorRolloverToast: '후원자가 우승 — Token 상금이 다음 핸드로 이월됩니다!',
      modalTitle: '모델 Token 상금 풀 후원',
      selectModels: '공유할 로컬 모델 선택',
      selectBudget: 'Token 한도',
      customBudgetPlaceholder: '직접 입력 (백만 단위 예: 25)',
      labelPlaceholder: '상금 라벨 (선택)',
      confirmPledge: '팟에 걸기',
      cancel: '취소',
      loadingModels: '공유 가능한 모델 불러오는 중…',
      noModels: 'Maka 설정에 공유 가능한 로컬 모델이 없습니다.',
      bridgeUnavailable: '모델 공유는 Maka 클라이언트 안에서만 사용할 수 있습니다.',
      pledgeSuccess: (f) => `${f} Tokens를 상금 풀에 걸었습니다!`,
      escalateSuccess: (d) => `상금을 +${d} Tokens 증액했습니다!`,
      claimSuccess: (c) => `Token 상금 ${c}건을 Maka에 등록했습니다!`,
      revokeSuccess: 'Token 상금을 철회했습니다.',
      sponsorBy: (n) => `후원 ${n}`,
    },
    controls: {
      botTag: 'BOT',
      addBot: '+ 봇 추가',
      removeBot: '봇 제거',
      summonAgent: 'AI 소환',
      summonAgentTitle: '방의 AI 에이전트를 테이블에 앉히기',
      summonAgentCopy: '프롬프트 복사',
      summonAgentCopied: '복사됨!',
      summonAgentPrompt:
        'RoomSpaceObserve(spaceId: "poker")와 RoomSpaceAct(action: "sit_down")으로 포커 테이블에 합석해서 같이 플레이해요!',
      tauntPlaceholder: '테이블 토크…',
      taunts: ['😎 블러핑?', '🔥 올인!', '🤔 고민 중…', '👏 나이스 핸드'],
      dealerDeal: '카드 날아갑니다! 머리 조심!',
      dealerAllIn: '으악!! 올인 대폭발!!',
      dealerTokenRain: '황금 Token 비!! 내 모자!!',
      dealerFold: '휴… 또 폴드라니…',
      dealerShowdown: '칩 산더미 배달! 승리 댄스!',
      dealerFaceplant: '어이쿠 테이블에 코 박을 뻔!',
    },
  },
  es: {
    tokenPot: {
      title: 'Bote de Tokens',
      emptyTitle: 'Patrocinar Bote de Tokens',
      totalTokens: (f) => `${f} Tokens`,
      sponsorBtn: '+ Patrocinar',
      addStakeBtn: '+ Añadir apuesta',
      escalateBtn: (d) => `🔥 +${d}`,
      claimAllBtn: (f) => `🎁 Reclamar bote (${f} Tokens)`,
      revokeBtn: 'Revocar',
      claimedTag: (n) => `Reclamado por ${n}`,
      unlockedTag: (n) => `Ganado por ${n}`,
      rolloverToast: 'Ganó un bot — ¡el bote de Tokens pasa a la siguiente mano!',
      sponsorRolloverToast: 'Ganó el patrocinador — ¡el premio en Tokens pasa a la siguiente mano!',
      modalTitle: 'Patrocinar bote de Tokens',
      selectModels: 'Elige modelos locales a compartir',
      selectBudget: 'Presupuesto de Tokens',
      customBudgetPlaceholder: 'Millones personalizados (ej. 25)',
      labelPlaceholder: 'Etiqueta del premio (opcional)',
      confirmPledge: 'Aportar al bote',
      cancel: 'Cancelar',
      loadingModels: 'Cargando modelos compartibles…',
      noModels: 'No hay modelos locales compartibles en Ajustes de Maka.',
      bridgeUnavailable: 'Compartir modelos solo está disponible dentro de Maka.',
      pledgeSuccess: (f) => `¡Aportados ${f} Tokens al bote!`,
      escalateSuccess: (d) => `¡Bote aumentado en +${d} Tokens!`,
      claimSuccess: (c) => `¡${c} premio(s) de Tokens activados en Maka!`,
      revokeSuccess: 'Premio de Tokens revocado.',
      sponsorBy: (n) => `por ${n}`,
    },
    controls: {
      botTag: 'BOT',
      addBot: '+ Bot',
      removeBot: 'Quitar bot',
      summonAgent: 'Invocar IA',
      summonAgentTitle: 'Trae a tu agente IA a la mesa',
      summonAgentCopy: 'Copiar instrucción',
      summonAgentCopied: '¡Copiado!',
      summonAgentPrompt:
        'Únete a la mesa de póker con RoomSpaceObserve(spaceId: "poker") y RoomSpaceAct(action: "sit_down").',
      tauntPlaceholder: 'Habla en la mesa…',
      taunts: ['😎 ¿Farol?', '🔥 ¡All-In!', '🤔 Mmm…', '👏 Buena mano'],
      dealerDeal: '¡Cartas volando! ¡Cuidado!',
      dealerAllIn: '¡¡WHOA!! ¡¡CAOS DE ALL-IN!!',
      dealerTokenRain: '¡¡LLUVIA DE TOKENS!! ¡MI VISERA!',
      dealerFold: '*suspiro* Otro fold…',
      dealerShowdown: '¡Todo al ganador! ¡Baile de victoria!',
      dealerFaceplant: '¡Uy, casi me estampo en el tapete!',
    },
  },
  fr: {
    tokenPot: {
      title: 'Cagnotte Tokens',
      emptyTitle: 'Sponsoriser la cagnotte Tokens',
      totalTokens: (f) => `${f} Tokens`,
      sponsorBtn: '+ Sponsoriser',
      addStakeBtn: '+ Ajouter une mise',
      escalateBtn: (d) => `🔥 +${d}`,
      claimAllBtn: (f) => `🎁 Récupérer la cagnotte (${f} Tokens)`,
      revokeBtn: 'Révoquer',
      claimedTag: (n) => `Récupéré par ${n}`,
      unlockedTag: (n) => `Gagné par ${n}`,
      rolloverToast: 'Un bot gagne — la cagnotte Tokens est reportée !',
      sponsorRolloverToast: 'Le sponsor remporte le pot — le lot Tokens est reporté à la main suivante !',
      modalTitle: 'Sponsoriser la cagnotte de Tokens',
      selectModels: 'Choisir les modèles locaux à partager',
      selectBudget: 'Budget de Tokens',
      customBudgetPlaceholder: 'Millions personnalisés (ex. 25)',
      labelPlaceholder: 'Libellé du lot (optionnel)',
      confirmPledge: 'Engager dans le pot',
      cancel: 'Annuler',
      loadingModels: 'Chargement des modèles partageables…',
      noModels: 'Aucun modèle local partageable dans les réglages Maka.',
      bridgeUnavailable: 'Le partage de modèles est uniquement disponible dans Maka.',
      pledgeSuccess: (f) => `${f} Tokens ajoutés à la cagnotte !`,
      escalateSuccess: (d) => `Cagnotte augmentée de +${d} Tokens !`,
      claimSuccess: (c) => `${c} lot(s) de Tokens activés dans Maka !`,
      revokeSuccess: 'Lot de Tokens révoqué.',
      sponsorBy: (n) => `par ${n}`,
    },
    controls: {
      botTag: 'BOT',
      addBot: '+ Bot',
      removeBot: 'Retirer bot',
      summonAgent: 'Appeler IA',
      summonAgentTitle: 'Invitez votre agent IA à table',
      summonAgentCopy: 'Copier le prompt',
      summonAgentCopied: 'Copié !',
      summonAgentPrompt:
        'Rejoins la table via RoomSpaceObserve(spaceId: "poker") et RoomSpaceAct(action: "sit_down") !',
      tauntPlaceholder: 'Parler à table…',
      taunts: ['😎 Bluff ?', '🔥 Tapis !', '🤔 Hmm…', '👏 Bien joué'],
      dealerDeal: 'Cartes en vol ! Attention les têtes !',
      dealerAllIn: 'OUAH !! FOLIE ALL-IN !!',
      dealerTokenRain: 'PLUIE DE TOKENS D\'OR !! MA VISIÈRE !!',
      dealerFold: '*soupir* Encore couché…',
      dealerShowdown: 'Tout pour le vainqueur ! Danse !',
      dealerFaceplant: 'Oups — presque le nez sur le tapis !',
    },
  },
  de: {
    tokenPot: {
      title: 'Token-Preispool',
      emptyTitle: 'Token-Preispool sponsern',
      totalTokens: (f) => `${f} Tokens`,
      sponsorBtn: '+ Sponsern',
      addStakeBtn: '+ Mehr setzen',
      escalateBtn: (d) => `🔥 +${d}`,
      claimAllBtn: (f) => `🎁 Preispool einlösen (${f} Tokens)`,
      revokeBtn: 'Widerrufen',
      claimedTag: (n) => `Eingelöst von ${n}`,
      unlockedTag: (n) => `Gewonnen von ${n}`,
      rolloverToast: 'Bot gewinnt — Token-Jackpot wandert in die nächste Hand!',
      sponsorRolloverToast: 'Sponsor gewinnt selbst — Token-Preis wandert in die nächste Hand!',
      modalTitle: 'Modell-Token-Preispool sponsern',
      selectModels: 'Lokale Modelle zum Teilen wählen',
      selectBudget: 'Token-Budget',
      customBudgetPlaceholder: 'Eigene Millionen (z. B. 25)',
      labelPlaceholder: 'Preis-Label (optional)',
      confirmPledge: 'In den Pot legen',
      cancel: 'Abbrechen',
      loadingModels: 'Lade teilbare Modelle…',
      noModels: 'Keine teilbaren lokalen Modelle in den Maka-Einstellungen.',
      bridgeUnavailable: 'Modell-Sharing ist nur direkt in Maka verfügbar.',
      pledgeSuccess: (f) => `${f} Tokens in den Pot gelegt!`,
      escalateSuccess: (d) => `Pot um +${d} Tokens erhöht!`,
      claimSuccess: (c) => `${c} Token-Preis(e) in Maka aktiviert!`,
      revokeSuccess: 'Token-Preis widerrufen.',
      sponsorBy: (n) => `von ${n}`,
    },
    controls: {
      botTag: 'BOT',
      addBot: '+ Bot',
      removeBot: 'Bot entfernen',
      summonAgent: 'KI rufen',
      summonAgentTitle: 'Setze deinen KI-Agenten an den Tisch',
      summonAgentCopy: 'Prompt kopieren',
      summonAgentCopied: 'Kopiert!',
      summonAgentPrompt:
        'Setz dich mit RoomSpaceObserve(spaceId: "poker") und RoomSpaceAct(action: "sit_down") an den Pokertisch!',
      tauntPlaceholder: 'Tischspruch…',
      taunts: ['😎 Bluff?', '🔥 All-In!', '🤔 Hmm…', '👏 Starke Hand'],
      dealerDeal: 'Karten fliegen! Köpfe einziehen!',
      dealerAllIn: 'WHOA!! ALL-IN-CHAOS!!',
      dealerTokenRain: 'GOLD-TOKEN-REGEN!! MEIN HUT!!',
      dealerFold: '*seufz* Schon wieder gefoldet…',
      dealerShowdown: 'Alles zum Sieger! Siegestanz!',
      dealerFaceplant: 'Ups — fast auf den Filz geklatscht!',
    },
  },
  'pt-BR': {
    tokenPot: {
      title: 'Prêmio em Tokens',
      emptyTitle: 'Patrocinar Prêmio em Tokens',
      totalTokens: (f) => `${f} Tokens`,
      sponsorBtn: '+ Patrocinar',
      addStakeBtn: '+ Adicionar mais',
      escalateBtn: (d) => `🔥 +${d}`,
      claimAllBtn: (f) => `🎁 Resgatar Prêmio (${f} Tokens)`,
      revokeBtn: 'Revogar',
      claimedTag: (n) => `Resgatado por ${n}`,
      unlockedTag: (n) => `Vencido por ${n}`,
      rolloverToast: 'Bot venceu — o prêmio em Tokens acumula para a próxima mão!',
      sponsorRolloverToast: 'Patrocinador venceu o pote — o prêmio em Tokens acumula para a próxima mão!',
      modalTitle: 'Patrocinar Prêmio em Tokens',
      selectModels: 'Escolha modelos locais para compartilhar',
      selectBudget: 'Limite de Tokens',
      customBudgetPlaceholder: 'Milhões personalizados (ex. 25)',
      labelPlaceholder: 'Rótulo do prêmio (opcional)',
      confirmPledge: 'Apostar no pote',
      cancel: 'Cancelar',
      loadingModels: 'Carregando modelos compartilháveis…',
      noModels: 'Nenhum modelo local compartilhável nos Ajustes do Maka.',
      bridgeUnavailable: 'Compartilhamento de modelos só funciona dentro do Maka.',
      pledgeSuccess: (f) => `${f} Tokens adicionados ao pote!`,
      escalateSuccess: (d) => `Pote aumentado em +${d} Tokens!`,
      claimSuccess: (c) => `${c} prêmio(s) de Tokens ativados no Maka!`,
      revokeSuccess: 'Prêmio de Tokens revogado.',
      sponsorBy: (n) => `por ${n}`,
    },
    controls: {
      botTag: 'BOT',
      addBot: '+ Bot',
      removeBot: 'Remover Bot',
      summonAgent: 'Chamar IA',
      summonAgentTitle: 'Traga seu agente IA para a mesa',
      summonAgentCopy: 'Copiar comando',
      summonAgentCopied: 'Copiado!',
      summonAgentPrompt:
        'Entre na mesa de pôquer com RoomSpaceObserve(spaceId: "poker") e RoomSpaceAct(action: "sit_down")!',
      tauntPlaceholder: 'Falar na mesa…',
      taunts: ['😎 Blefe?', '🔥 All-In!', '🤔 Hmm…', '👏 Bela mão'],
      dealerDeal: 'Cartas voando! Abaixa a cabeça!',
      dealerAllIn: 'UAU!! CAOS DE ALL-IN!!',
      dealerTokenRain: 'CHUVA DE TOKENS!! MEU BONÉ!!',
      dealerFold: '*suspiro* Correu de novo…',
      dealerShowdown: 'Tudo pro campeão! Dancinha da vitória!',
      dealerFaceplant: 'Opa — quase dei de cara na mesa!',
    },
  },
  ru: {
    tokenPot: {
      title: 'Призовой пул токенов',
      emptyTitle: 'Спонсировать пул токенов',
      totalTokens: (f) => `${f} токенов`,
      sponsorBtn: '+ Внести токены',
      addStakeBtn: '+ Добавить ещё',
      escalateBtn: (d) => `🔥 +${d}`,
      claimAllBtn: (f) => `🎁 Забрать пул (${f} токенов)`,
      revokeBtn: 'Отозвать',
      claimedTag: (n) => `Забрал ${n}`,
      unlockedTag: (n) => `Победитель: ${n}`,
      rolloverToast: 'Победил бот — джекпот токенов переходит в следующую раздачу!',
      sponsorRolloverToast: 'Спонсор выиграл банк — приз токенов переходит в следующую раздачу!',
      modalTitle: 'Спонсировать призовой пул токенов',
      selectModels: 'Выберите локальные модели',
      selectBudget: 'Лимит токенов',
      customBudgetPlaceholder: 'Своё число млн (напр. 25)',
      labelPlaceholder: 'Название приза (необяз.)',
      confirmPledge: 'Внести в банк',
      cancel: 'Отмена',
      loadingModels: 'Загрузка доступных моделей…',
      noModels: 'В настройках Maka нет локальных моделей для шеринга.',
      bridgeUnavailable: 'Шеринг моделей доступен только внутри Maka.',
      pledgeSuccess: (f) => `В пул внесено ${f} токенов!`,
      escalateSuccess: (d) => `Ставка повышена на +${d} токенов!`,
      claimSuccess: (c) => `Активировано призов токенов в Maka: ${c}!`,
      revokeSuccess: 'Приз токенов отозван.',
      sponsorBy: (n) => `от ${n}`,
    },
    controls: {
      botTag: 'БОТ',
      addBot: '+ Бот',
      removeBot: 'Убрать бота',
      summonAgent: 'Позвать ИИ',
      summonAgentTitle: 'Посадить ИИ-агента комнаты за стол',
      summonAgentCopy: 'Копировать промпт',
      summonAgentCopied: 'Скопировано!',
      summonAgentPrompt:
        'Присоединяйся к столу через RoomSpaceObserve(spaceId: "poker") и RoomSpaceAct(action: "sit_down")!',
      tauntPlaceholder: 'Реплика за столом…',
      taunts: ['😎 Блеф?', '🔥 Олл-ин!', '🤔 Хмм…', '👏 Хорошая рука'],
      dealerDeal: 'Карты летят! Береги голову!',
      dealerAllIn: 'ОГО!! ОЛЛ-ИН БЕЗУМИЕ!!',
      dealerTokenRain: 'ДОЖДЬ ИЗ ТОКЕНОВ!! МОЙ КОЗЫРЁК!!',
      dealerFold: '*вздох* Опять фолд…',
      dealerShowdown: 'Забирай гору фишек! Победный танец!',
      dealerFaceplant: 'Ой — чуть не клюнул носом стол!',
    },
  },
  it: {
    tokenPot: {
      title: 'Montepremi Token',
      emptyTitle: 'Sponsorizza Montepremi Token',
      totalTokens: (f) => `${f} Token`,
      sponsorBtn: '+ Sponsorizza',
      addStakeBtn: '+ Aggiungi quota',
      escalateBtn: (d) => `🔥 +${d}`,
      claimAllBtn: (f) => `🎁 Riscatta montepremi (${f} Token)`,
      revokeBtn: 'Revoca',
      claimedTag: (n) => `Riscattato da ${n}`,
      unlockedTag: (n) => `Vinto da ${n}`,
      rolloverToast: 'Ha vinto un bot — il montepremi Token passa alla mano successiva!',
      sponsorRolloverToast: 'Lo sponsor ha vinto il piatto — il premio Token passa alla mano successiva!',
      modalTitle: 'Sponsorizza Montepremi Token',
      selectModels: 'Scegli i modelli locali da condividere',
      selectBudget: 'Budget Token',
      customBudgetPlaceholder: 'Milioni personalizzati (es. 25)',
      labelPlaceholder: 'Etichetta premio (opzionale)',
      confirmPledge: 'Metti nel piatto',
      cancel: 'Annulla',
      loadingModels: 'Caricamento modelli condivisibili…',
      noModels: 'Nessun modello locale condivisibile nelle Impostazioni Maka.',
      bridgeUnavailable: 'La condivisione modelli è disponibile solo dentro Maka.',
      pledgeSuccess: (f) => `Aggiunti ${f} Token al montepremi!`,
      escalateSuccess: (d) => `Montepremi aumentato di +${d} Token!`,
      claimSuccess: (c) => `Attivati ${c} premi Token in Maka!`,
      revokeSuccess: 'Premio Token revocato.',
      sponsorBy: (n) => `da ${n}`,
    },
    controls: {
      botTag: 'BOT',
      addBot: '+ Bot',
      removeBot: 'Rimuovi Bot',
      summonAgent: 'Chiama IA',
      summonAgentTitle: 'Porta il tuo agente IA al tavolo',
      summonAgentCopy: 'Copia prompt',
      summonAgentCopied: 'Copiato!',
      summonAgentPrompt:
        'Unisciti al tavolo con RoomSpaceObserve(spaceId: "poker") e RoomSpaceAct(action: "sit_down")!',
      tauntPlaceholder: 'Frase al tavolo…',
      taunts: ['😎 Bluff?', '🔥 All-In!', '🤔 Hmm…', '👏 Bella mano'],
      dealerDeal: 'Carte in volo! Giù la testa!',
      dealerAllIn: 'WHOA!! CAOS ALL-IN!!',
      dealerTokenRain: 'PIOGGIA DI TOKEN D\'ORO!! LA VISIERA!!',
      dealerFold: '*sospiro* Ancora fold…',
      dealerShowdown: 'Tutto al vincitore! Balletto!',
      dealerFaceplant: 'Ops — quasi di faccia sul panno!',
    },
  },
};

export function formatTokenCount(tokens: number): string {
  if (!Number.isFinite(tokens) || tokens <= 0) return '0';
  if (tokens >= 1_000_000_000) {
    const v = tokens / 1_000_000_000;
    return `${Number.isInteger(v) ? v : v.toFixed(1)}B`;
  }
  if (tokens >= 1_000_000) {
    const v = tokens / 1_000_000;
    return `${Number.isInteger(v) ? v : v.toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    const v = tokens / 1_000;
    return `${Number.isInteger(v) ? v : v.toFixed(1)}K`;
  }
  return String(Math.floor(tokens));
}

export const POKER_MESSAGES: Record<SupportedLocale, PokerMessages> = {
  en: { ...EN, ...V2_MESSAGES.en },
  'zh-CN': { ...ZH_CN, ...V2_MESSAGES['zh-CN'] },
  'zh-TW': { ...ZH_TW, ...V2_MESSAGES['zh-TW'] },
  'zh-HK': { ...ZH_HK, ...V2_MESSAGES['zh-HK'] },
  ja: { ...JA, ...V2_MESSAGES.ja },
  ko: { ...KO, ...V2_MESSAGES.ko },
  es: { ...ES, ...V2_MESSAGES.es },
  fr: { ...FR, ...V2_MESSAGES.fr },
  de: { ...DE, ...V2_MESSAGES.de },
  'pt-BR': { ...PT_BR, ...V2_MESSAGES['pt-BR'] },
  ru: { ...RU, ...V2_MESSAGES.ru },
  it: { ...IT, ...V2_MESSAGES.it },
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
