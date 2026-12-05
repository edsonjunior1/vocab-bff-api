import {
  LEVELS,
  type Level,
  type Topic,
  type WordItem,
} from '../schemas/word.schema.js';

export interface CuratedWordEntry extends WordItem {
  topic: Topic;
  level: Level;
}

export const FALLBACK_WORDS: readonly CuratedWordEntry[] = [
  // ===================== GENERAL =====================
  // A2
  {
    topic: 'general',
    level: 'A2',
    word: 'Reliable',
    description: 'Confiável; alguém ou algo com quem você pode contar sempre que precisar.',
    useCase: 'My neighbor is very reliable and waters my plants when I travel.',
  },
  {
    topic: 'general',
    level: 'A2',
    word: 'Improve',
    description: 'Melhorar; tornar algo melhor em qualidade, habilidade ou resultado.',
    useCase: 'Reading ten pages every night helped me improve my English vocabulary.',
  },
  {
    topic: 'general',
    level: 'A2',
    word: 'Helpful',
    description: 'Prestativo ou útil; que oferece assistência ou facilita uma tarefa.',
    useCase: 'The receptionist gave us helpful tips about public transport.',
  },
  // B1
  {
    topic: 'general',
    level: 'B1',
    word: 'Approach',
    description: 'Abordagem ou forma de lidar com um problema, tarefa ou situação.',
    useCase: 'We need a calmer approach to solve this disagreement.',
  },
  {
    topic: 'general',
    level: 'B1',
    word: 'Challenge',
    description: 'Desafio; uma tarefa difícil que exige esforço e determinação.',
    useCase: 'Moving to another country was the biggest challenge of her career.',
  },
  {
    topic: 'general',
    level: 'B1',
    word: 'Achieve',
    description: 'Alcançar ou conquistar um objetivo após esforço contínuo.',
    useCase: 'With consistent practice, you can achieve fluency faster than expected.',
  },
  // B2
  {
    topic: 'general',
    level: 'B2',
    word: 'Resilient',
    description: 'Resiliente; capaz de se recuperar rapidamente de dificuldades ou se adaptar bem a mudanças.',
    useCase: 'The local community proved resilient after the severe winter storm.',
  },
  {
    topic: 'general',
    level: 'B2',
    word: 'Thorough',
    description: 'Minucioso ou completo; feito com atenção cuidadosa a todos os detalhes.',
    useCase: 'She conducted a thorough review of the report before submitting it.',
  },
  {
    topic: 'general',
    level: 'B2',
    word: 'Perspective',
    description: 'Perspectiva; maneira particular de enxergar ou interpretar uma situação.',
    useCase: 'Talking to people from different backgrounds broadened my perspective.',
  },
  {
    topic: 'general',
    level: 'B2',
    word: 'Substantial',
    description: 'Substancial; grande em quantidade, valor ou importância.',
    useCase: 'There has been a substantial increase in remote study over the past year.',
  },
  // C1
  {
    topic: 'general',
    level: 'C1',
    word: 'Nuance',
    description: 'Nuance; diferença sutil de significado, tom, expressão ou sentimento.',
    useCase: 'Understanding cultural nuances is essential when translating idiomatic expressions.',
  },
  {
    topic: 'general',
    level: 'C1',
    word: 'Ubiquitous',
    description: 'Onipresente; algo que parece estar em toda parte ao mesmo tempo.',
    useCase: 'Contactless payments have become ubiquitous across major cities.',
  },
  {
    topic: 'general',
    level: 'C1',
    word: 'Pragmatic',
    description: 'Pragmático; focado em soluções práticas e realistas em vez de teorias abstratas.',
    useCase: 'They adopted a pragmatic strategy that delivered immediate results.',
  },

  // ===================== TECHNOLOGY =====================
  // A2
  {
    topic: 'technology',
    level: 'A2',
    word: 'Backup',
    description: 'Cópia de segurança; arquivo duplicado para proteger dados contra perdas.',
    useCase: 'Always keep a backup of your important documents in the cloud.',
  },
  {
    topic: 'technology',
    level: 'A2',
    word: 'Update',
    description: 'Atualização; versão mais recente de um software com correções ou novos recursos.',
    useCase: 'Please restart your laptop to install the latest security update.',
  },
  {
    topic: 'technology',
    level: 'A2',
    word: 'Device',
    description: 'Dispositivo; equipamento eletrônico como celular, tablet ou computador.',
    useCase: 'You can connect up to three devices to the same Wi-Fi account.',
  },
  // B1
  {
    topic: 'technology',
    level: 'B1',
    word: 'Deploy',
    description: 'Implantar ou publicar uma aplicação para que fique disponível aos usuários.',
    useCase: 'The engineering team plans to deploy the new checkout page on Friday.',
  },
  {
    topic: 'technology',
    level: 'B1',
    word: 'Bandwidth',
    description: 'Largura de banda; capacidade máxima de transferência de dados de uma rede.',
    useCase: 'High-definition video calls consume a significant amount of bandwidth.',
  },
  {
    topic: 'technology',
    level: 'B1',
    word: 'Troubleshoot',
    description: 'Diagnosticar e solucionar falhas técnicas de forma sistemática.',
    useCase: 'The support analyst helped us troubleshoot the VPN connection issue.',
  },
  // B2
  {
    topic: 'technology',
    level: 'B2',
    word: 'Scalable',
    description: 'Escalável; sistema capaz de lidar com aumento de demanda sem perder desempenho.',
    useCase: 'We designed a scalable backend architecture to support peak traffic.',
  },
  {
    topic: 'technology',
    level: 'B2',
    word: 'Latency',
    description: 'Latência; tempo de atraso entre o envio de uma solicitação e o recebimento da resposta.',
    useCase: 'Moving servers closer to users reduced API latency by forty percent.',
  },
  {
    topic: 'technology',
    level: 'B2',
    word: 'Redundancy',
    description: 'Redundância; duplicação planejada de componentes críticos para evitar paradas.',
    useCase: 'Database redundancy ensured zero downtime during the hardware upgrade.',
  },
  {
    topic: 'technology',
    level: 'B2',
    word: 'Bottleneck',
    description: 'Gargalo; ponto específico que limita o desempenho geral de um fluxo ou sistema.',
    useCase: 'Unindexed database queries were the main bottleneck in our checkout flow.',
  },
  // C1
  {
    topic: 'technology',
    level: 'C1',
    word: 'Idempotent',
    description: 'Idempotente; operação que produz o mesmo resultado mesmo se executada várias vezes.',
    useCase: 'Payment webhooks should be idempotent so retries never charge customers twice.',
  },
  {
    topic: 'technology',
    level: 'C1',
    word: 'Mitigate',
    description: 'Mitigar; reduzir a gravidade, o risco ou o impacto de uma falha ou ameaça.',
    useCase: 'Rate limiting and caching help mitigate unexpected traffic spikes.',
  },
  {
    topic: 'technology',
    level: 'C1',
    word: 'Ephemeral',
    description: 'Efêmero; recurso ou instância que existe apenas por um curto período de tempo.',
    useCase: 'Serverless containers are ephemeral and should not hold critical state in memory.',
  },

  // ===================== BUSINESS =====================
  // A2
  {
    topic: 'business',
    level: 'A2',
    word: 'Deadline',
    description: 'Prazo final; data ou horário limite para entregar uma tarefa ou projeto.',
    useCase: 'We worked extra hours to meet the client deadline on Tuesday.',
  },
  {
    topic: 'business',
    level: 'A2',
    word: 'Invoice',
    description: 'Fatura ou nota fiscal; documento enviado ao cliente detalhando valores a pagar.',
    useCase: 'The finance department sends each monthly invoice on the first business day.',
  },
  {
    topic: 'business',
    level: 'A2',
    word: 'Colleague',
    description: 'Colega de trabalho; pessoa que atua na mesma empresa ou equipe.',
    useCase: 'I asked a colleague to review my presentation slides before the meeting.',
  },
  // B1
  {
    topic: 'business',
    level: 'B1',
    word: 'Stakeholder',
    description: 'Parte interessada; pessoa ou grupo impactado pelas decisões de um projeto.',
    useCase: 'Every key stakeholder approved the revised launch timeline.',
  },
  {
    topic: 'business',
    level: 'B1',
    word: 'Revenue',
    description: 'Receita; valor total obtido por uma empresa com vendas de produtos ou serviços.',
    useCase: 'Recurring subscriptions now generate over half of our annual revenue.',
  },
  {
    topic: 'business',
    level: 'B1',
    word: 'Negotiate',
    description: 'Negociar; discutir termos e condições até alcançar um acordo mútuo.',
    useCase: 'Both partners met to negotiate a fairer delivery schedule.',
  },
  // B2
  {
    topic: 'business',
    level: 'B2',
    word: 'Forecast',
    description: 'Previsão ou projeção financeira/operacional baseada em dados históricos e tendências.',
    useCase: 'Our quarterly sales forecast was adjusted after the new product launch.',
  },
  {
    topic: 'business',
    level: 'B2',
    word: 'Streamline',
    description: 'Otimizar ou simplificar processos eliminando etapas desnecessárias.',
    useCase: 'Automating approvals helped streamline the entire onboarding workflow.',
  },
  {
    topic: 'business',
    level: 'B2',
    word: 'Feasible',
    description: 'Viável; algo possível de ser executado considerando tempo, orçamento e recursos.',
    useCase: 'Launching in three markets simultaneously is not financially feasible right now.',
  },
  {
    topic: 'business',
    level: 'B2',
    word: 'Benchmark',
    description: 'Referência de mercado utilizada para comparar desempenho e qualidade.',
    useCase: 'We used industry benchmarks to evaluate our customer retention rate.',
  },
  // C1
  {
    topic: 'business',
    level: 'C1',
    word: 'Synergy',
    description: 'Sinergia; ganho combinado quando duas equipes ou empresas geram mais valor juntas.',
    useCase: 'The acquisition created operational synergy across logistics and distribution.',
  },
  {
    topic: 'business',
    level: 'C1',
    word: 'Viability',
    description: 'Viabilidade; capacidade de um negócio ou iniciativa se sustentar no longo prazo.',
    useCase: 'Investors closely examined the long-term viability of the subscription model.',
  },
  {
    topic: 'business',
    level: 'C1',
    word: 'Leverage',
    description: 'Alavancar ou utilizar estrategicamente um recurso existente para obter vantagem.',
    useCase: 'The company leveraged its existing user base to expand into financial services.',
  },

  // ===================== TRAVEL =====================
  // A2
  {
    topic: 'travel',
    level: 'A2',
    word: 'Boarding pass',
    description: 'Cartão de embarque; bilhete necessário para entrar no avião.',
    useCase: 'Keep your passport and boarding pass ready at the departure gate.',
  },
  {
    topic: 'travel',
    level: 'A2',
    word: 'Luggage',
    description: 'Bagagem; malas e mochilas levadas durante uma viagem.',
    useCase: 'My luggage arrived at baggage claim twenty minutes after landing.',
  },
  {
    topic: 'travel',
    level: 'A2',
    word: 'Reservation',
    description: 'Reserva; agendamento prévio de quarto de hotel, voo ou mesa.',
    useCase: 'I made a hotel reservation near the central train station.',
  },
  // B1
  {
    topic: 'travel',
    level: 'B1',
    word: 'Itinerary',
    description: 'Itinerário ou roteiro; plano detalhado com datas, horários e destinos da viagem.',
    useCase: 'Our itinerary includes three days in Lisbon and two days in Porto.',
  },
  {
    topic: 'travel',
    level: 'B1',
    word: 'Layover',
    description: 'Escala ou conexão; parada intermediária entre dois voos.',
    useCase: 'We had a four-hour layover in Madrid before catching the flight to Rome.',
  },
  {
    topic: 'travel',
    level: 'B1',
    word: 'Customs',
    description: 'Alfândega; controle oficial de bagagens e mercadorias ao entrar em um país.',
    useCase: 'Passing through customs took less than fifteen minutes at the airport.',
  },
  // B2
  {
    topic: 'travel',
    level: 'B2',
    word: 'Accommodate',
    description: 'Acomodar ou atender a uma necessidade especial de hospedagem ou horário.',
    useCase: 'The boutique hotel kindly accommodated our request for an early check-in.',
  },
  {
    topic: 'travel',
    level: 'B2',
    word: 'Off-peak',
    description: 'Fora de pico ou baixa temporada; período com menor movimento e tarifas mais baixas.',
    useCase: 'Traveling during off-peak months saves money and avoids crowded landmarks.',
  },
  {
    topic: 'travel',
    level: 'B2',
    word: 'Jet lag',
    description: 'Desconforto físico causado pela mudança rápida entre vários fusos horários.',
    useCase: 'Drinking plenty of water and getting sunlight helps reduce jet lag.',
  },
  // C1
  {
    topic: 'travel',
    level: 'C1',
    word: 'Excursion',
    description: 'Excursão ou passeio curto organizado para explorar uma região ou atração.',
    useCase: 'We booked a guided coastal excursion to explore hidden sea caves.',
  },
  {
    topic: 'travel',
    level: 'C1',
    word: 'Uncharted',
    description: 'Inexplorado ou pouco conhecido; lugar fora dos roteiros turísticos tradicionais.',
    useCase: 'They preferred hiking through uncharted mountain trails away from resorts.',
  },
  {
    topic: 'travel',
    level: 'C1',
    word: 'Hospitality',
    description: 'Hospitalidade; acolhimento generoso e cordial oferecido a visitantes e hóspedes.',
    useCase: 'The warm hospitality of the innkeepers made our stay unforgettable.',
  },

  // ===================== DAILY =====================
  // A2
  {
    topic: 'daily',
    level: 'A2',
    word: 'Grocery',
    description: 'Compras de supermercado ou mercearia; itens básicos de alimentação e casa.',
    useCase: 'I usually do my weekly grocery shopping on Saturday morning.',
  },
  {
    topic: 'daily',
    level: 'A2',
    word: 'Chore',
    description: 'Tarefa doméstica rotineira, como lavar louça, varrer ou organizar o quarto.',
    useCase: 'Folding laundry is the only household chore I still need to finish today.',
  },
  {
    topic: 'daily',
    level: 'A2',
    word: 'Routine',
    description: 'Rotina; sequência habitual de atividades realizadas todos os dias.',
    useCase: 'A short morning walk has become part of my daily routine.',
  },
  // B1
  {
    topic: 'daily',
    level: 'B1',
    word: 'Commute',
    description: 'Trajeto diário de ida e volta entre casa e trabalho ou faculdade.',
    useCase: 'Listening to podcasts makes my forty-minute train commute feel shorter.',
  },
  {
    topic: 'daily',
    level: 'B1',
    word: 'Errand',
    description: 'Pendência rápida fora de casa, como ir ao banco, farmácia ou correios.',
    useCase: 'I have to run a few errands during lunch before the bank closes.',
  },
  {
    topic: 'daily',
    level: 'B1',
    word: 'Leftovers',
    description: 'Sobras de comida guardadas de uma refeição anterior.',
    useCase: 'We heated up yesterday’s pasta leftovers for a quick dinner.',
  },
  // B2
  {
    topic: 'daily',
    level: 'B2',
    word: 'Declutter',
    description: 'Destralhar ou organizar um espaço removendo objetos sem utilidade.',
    useCase: 'We spent Sunday afternoon decluttering the home office and donating old books.',
  },
  {
    topic: 'daily',
    level: 'B2',
    word: 'Unwind',
    description: 'Relaxar e desacelerar após um dia intenso de trabalho ou estudos.',
    useCase: 'Reading fiction with a cup of tea helps me unwind before bed.',
  },
  {
    topic: 'daily',
    level: 'B2',
    word: 'Procrastinate',
    description: 'Procrastinar; adiar tarefas importantes mesmo sabendo que precisam ser feitas.',
    useCase: 'Breaking large tasks into small steps keeps me from procrastinating.',
  },
  // C1
  {
    topic: 'daily',
    level: 'C1',
    word: 'Mindful',
    description: 'Atento ou consciente; agir com atenção plena ao momento presente e às escolhas.',
    useCase: 'Being mindful of screen time before sleep noticeably improved her rest.',
  },
  {
    topic: 'daily',
    level: 'C1',
    word: 'Replenish',
    description: 'Reabastecer ou repor energia, mantimentos ou recursos gastos.',
    useCase: 'A quiet weekend in the countryside helped replenish my energy.',
  },
  {
    topic: 'daily',
    level: 'C1',
    word: 'Spontaneous',
    description: 'Espontâneo; algo feito por impulso natural, sem planejamento prévio.',
    useCase: 'They decided on a spontaneous picnic at the park because the weather was clear.',
  },
];

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const current = copy[i];
    const target = copy[j];
    if (current !== undefined && target !== undefined) {
      copy[i] = target;
      copy[j] = current;
    }
  }
  return copy;
}

function getAdjacentLevels(level: Level): Level[] {
  const index = LEVELS.indexOf(level);
  const adjacent: Level[] = [];
  if (index - 1 >= 0) {
    const lower = LEVELS[index - 1];
    if (lower) adjacent.push(lower);
  }
  if (index + 1 < LEVELS.length) {
    const upper = LEVELS[index + 1];
    if (upper) adjacent.push(upper);
  }
  for (const lvl of LEVELS) {
    if (lvl !== level && !adjacent.includes(lvl)) {
      adjacent.push(lvl);
    }
  }
  return adjacent;
}

export function selectFallbackWords(params: {
  topic: Topic;
  level: Level;
  count: number;
  excludeWords?: readonly string[];
}): WordItem[] {
  const { topic, level, count, excludeWords = [] } = params;
  const excludeSet = new Set(excludeWords.map((w) => w.trim().toLowerCase()));
  const adjacentLevels = getAdjacentLevels(level);

  const exactTier = shuffleArray(
    FALLBACK_WORDS.filter((item) => item.topic === topic && item.level === level),
  );

  const sameTopicTier = adjacentLevels.flatMap((adjLevel) =>
    shuffleArray(
      FALLBACK_WORDS.filter(
        (item) => item.topic === topic && item.level === adjLevel,
      ),
    ),
  );

  const sameLevelTier = shuffleArray(
    FALLBACK_WORDS.filter((item) => item.topic !== topic && item.level === level),
  );

  const remainingTier = shuffleArray(
    FALLBACK_WORDS.filter((item) => item.topic !== topic && item.level !== level),
  );

  const orderedTiers = [
    ...exactTier,
    ...sameTopicTier,
    ...sameLevelTier,
    ...remainingTier,
  ];

  const selected: WordItem[] = [];
  const usedWords = new Set<string>();

  // First pass: prefer words not in excludeSet
  for (const candidate of orderedTiers) {
    if (selected.length >= count) break;
    const normalized = candidate.word.trim().toLowerCase();
    if (excludeSet.has(normalized) || usedWords.has(normalized)) {
      continue;
    }
    usedWords.add(normalized);
    selected.push({
      word: candidate.word,
      description: candidate.description,
      useCase: candidate.useCase,
    });
  }

  // Second pass: if count still not reached, allow previously excluded words
  if (selected.length < count) {
    for (const candidate of orderedTiers) {
      if (selected.length >= count) break;
      const normalized = candidate.word.trim().toLowerCase();
      if (usedWords.has(normalized)) {
        continue;
      }
      usedWords.add(normalized);
      selected.push({
        word: candidate.word,
        description: candidate.description,
        useCase: candidate.useCase,
      });
    }
  }

  return selected;
}
