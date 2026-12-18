const header = document.querySelector('[data-header]');
const menuToggle = document.querySelector('[data-menu-toggle]');
const nav = document.querySelector('[data-nav]');

const updateHeader = () => {
  header?.classList.toggle('is-scrolled', window.scrollY > 30);
};

updateHeader();
window.addEventListener('scroll', updateHeader, { passive: true });

menuToggle?.addEventListener('click', () => {
  const isOpen = nav.classList.toggle('is-open');
  menuToggle.setAttribute('aria-expanded', String(isOpen));
});

nav?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    nav.classList.remove('is-open');
    menuToggle?.setAttribute('aria-expanded', 'false');
  });
});

const revealItems = document.querySelectorAll('.reveal');
const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!prefersReduced) {
  revealItems.forEach((item, index) => {
    const rect = item.getBoundingClientRect();
    const isSmall = window.matchMedia('(max-width: 680px)').matches;
    const fromLeft = rect.left + rect.width / 2 < window.innerWidth / 2;
    const dx = isSmall ? 0 : (fromLeft ? -72 : 72);
    const dy = isSmall ? 18 : 26;
    item.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    item.style.transitionDelay = `${(index % 3) * 70}ms`;
  });
}

if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        entry.target.style.transform = 'translate3d(0, 0, 0)';
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -8% 0px' });
  revealItems.forEach((item) => revealObserver.observe(item));
} else {
  revealItems.forEach((item) => {
    item.classList.add('is-visible');
    item.style.transform = 'translate3d(0, 0, 0)';
  });
}

const filters = document.querySelectorAll('[data-filter]');
const projects = document.querySelectorAll('[data-category]');
const projectList = document.querySelector('.project-list');
filters.forEach((filter) => {
  filter.addEventListener('click', () => {
    const selected = filter.dataset.filter;

    filters.forEach((button) => {
      const isActive = button === filter;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });

    projectList?.classList.add('is-filtered');
    projects.forEach((project) => {
      const shouldShow = project.dataset.category === selected;
      project.classList.toggle('is-hidden', !shouldShow);
    });
  });
});

// Some portfolio previews run inside a sandbox that blocks links with
// target="_blank". Open dashboards in a new tab when possible and fall back
// to the current page so the visitor is never left with a button that appears
// to do nothing.
document.querySelectorAll('.project-link').forEach((link) => {
  const projectTitle = link.closest('.project-card')?.querySelector('.project-meta span')?.textContent?.trim();
  const linkLabel = link.textContent.replace(/\s+/g, ' ').trim();

  link.setAttribute('aria-label', `${linkLabel}${projectTitle ? `, ${projectTitle}` : ''}; abre em nova aba`);

  link.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    event.preventDefault();

    try {
      const dashboardWindow = window.open(link.href, '_blank');

      if (dashboardWindow) {
        dashboardWindow.opener = null;
        return;
      }
    } catch (error) {
      // The same-tab fallback below also covers sandbox security errors.
    }

    window.location.assign(link.href);
  });
});

document.querySelectorAll('[data-year]').forEach((node) => {
  node.textContent = String(new Date().getFullYear());
});

// ===== fundo: rede neural =====
// Desenho leve: linhas agrupadas por intensidade (um traço por grupo), brilho pronto em imagem
// (sem criar degradê a cada quadro), resolução limitada e pausa quando a aba não está visível.
(() => {
  const canvas = document.getElementById('bg-canvas');
  if (!canvas) return;
  const isMobile = window.matchMedia('(max-width: 680px)').matches;
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LINK = isMobile ? 12000 : 18000;   // distância² para ligar dois nós
  const CURSOR = 360;                       // alcance das linhas até o mouse
  const BUCKETS = 5;                        // grupos de intensidade das linhas
  let w, h, nodes = [], running = false, last = 0;
  let mx = -9999, my = -9999;

  // brilho pronto (desenhado uma vez só)
  const glow = document.createElement('canvas');
  glow.width = glow.height = 128;
  {
    const g = glow.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(41,215,255,.55)');
    grad.addColorStop(1, 'rgba(41,215,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }

  window.addEventListener('mousemove', (e) => { mx = e.clientX; my = e.clientY; }, { passive: true });
  document.addEventListener('mouseleave', () => { mx = -9999; my = -9999; });

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = isMobile ? 22 : Math.min(50, Math.round((w * h) / 30000));
    nodes = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - .5) * .28,
      vy: (Math.random() - .5) * .28,
      r: Math.random() * 1.9 + .9
    }));
  };

  const paths = Array.from({ length: BUCKETS }, () => new Path2D());

  const draw = () => {
    ctx.clearRect(0, 0, w, h);
    for (let b = 0; b < BUCKETS; b++) paths[b] = new Path2D();
    const near = mx > -1000;

    // move e liga os nós
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      a.x += a.vx; a.y += a.vy;
      if (a.x < 0 || a.x > w) a.vx *= -1;
      if (a.y < 0 || a.y > h) a.vy *= -1;
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < LINK) {
          const k = Math.min(BUCKETS - 1, Math.floor((1 - d2 / LINK) * BUCKETS));
          paths[k].moveTo(a.x, a.y); paths[k].lineTo(b.x, b.y);
        }
      }
    }
    ctx.lineWidth = .7;
    for (let b = 0; b < BUCKETS; b++) {
      ctx.strokeStyle = `rgba(90,170,255,${((b + .5) / BUCKETS) * .28})`;
      ctx.stroke(paths[b]);
    }

    // linhas do site até o mouse (agrupadas do mesmo jeito)
    if (!isMobile && near) {
      for (let b = 0; b < BUCKETS; b++) paths[b] = new Path2D();
      for (const n of nodes) {
        const d = Math.hypot(n.x - mx, n.y - my);
        if (d < CURSOR) {
          const k = Math.min(BUCKETS - 1, Math.floor((1 - d / CURSOR) * BUCKETS));
          paths[k].moveTo(mx, my); paths[k].lineTo(n.x, n.y);
        }
      }
      ctx.lineWidth = .8;
      for (let b = 0; b < BUCKETS; b++) {
        ctx.strokeStyle = `rgba(41,215,255,${((b + .5) / BUCKETS) * .5})`;
        ctx.stroke(paths[b]);
      }
      ctx.globalAlpha = .55;
      ctx.drawImage(glow, mx - 110, my - 110, 220, 220);
      ctx.globalAlpha = 1;
    }

    // nós
    for (const a of nodes) {
      const dm = near ? Math.hypot(a.x - mx, a.y - my) : 9999;
      const boost = dm < 260 ? 1 - dm / 260 : 0;
      if (boost > 0) {
        const s = 44 * (1 + boost);
        ctx.globalAlpha = boost;
        ctx.drawImage(glow, a.x - s / 2, a.y - s / 2, s, s);
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r * (1 + boost * 2.8), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${120 + boost * 60 | 0},${200 + boost * 50 | 0},255,${0.5 + boost * 0.5})`;
      ctx.fill();
    }
  };

  // celular: ~24 quadros por segundo; computador: o quanto a tela der
  const loop = (t) => {
    if (!running) return;
    if (!isMobile || t - last > 40) { last = t; draw(); }
    requestAnimationFrame(loop);
  };
  const start = () => { if (!running && !reduce) { running = true; requestAnimationFrame(loop); } };
  const stop = () => { running = false; };

  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { resize(); if (reduce) draw(); }, 150); });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

  resize();
  draw();
  start();
})();

// ===== cursor com halo =====
// Só anima enquanto o halo ainda está alcançando o mouse; parado, não gasta nada.
(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.matchMedia('(hover: none)').matches) return;
  const dot = document.createElement('div');
  dot.className = 'cursor-halo';
  document.body.appendChild(dot);
  let cx = -100, cy = -100, tx = -100, ty = -100, moving = false;
  const loop = () => {
    cx += (tx - cx) * 0.22;
    cy += (ty - cy) * 0.22;
    dot.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    if (Math.abs(tx - cx) > .3 || Math.abs(ty - cy) > .3) requestAnimationFrame(loop);
    else moving = false;
  };
  window.addEventListener('mousemove', (e) => {
    tx = e.clientX; ty = e.clientY;
    dot.classList.add('is-on');
    if (!moving) { moving = true; requestAnimationFrame(loop); }
  }, { passive: true });
  document.addEventListener('mouseleave', () => dot.classList.remove('is-on'));
})();

// ===== partículas nos botões =====
(() => {
  const buttons = document.querySelectorAll('.button');
  if (!buttons.length) return;
  const spawn = (btn, x, y, count = 10) => {
    const rect = btn.getBoundingClientRect();
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'btn-particle';
      const angle = Math.random() * Math.PI * 2;
      const dist = 24 + Math.random() * 46;
      p.style.left = `${x - rect.left}px`;
      p.style.top = `${y - rect.top}px`;
      p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      p.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
      p.style.setProperty('--sz', `${1 + Math.random() * 2.4}px`);
      p.style.setProperty('--hue', Math.random() > .5 ? '190' : '280');
      btn.appendChild(p);
      setTimeout(() => p.remove(), 900);
    }
  };
  buttons.forEach((btn) => {
    let last = 0;
    btn.addEventListener('mouseenter', (e) => spawn(btn, e.clientX, e.clientY, 16));
    btn.addEventListener('mousemove', (e) => {
      const now = performance.now();
      if (now - last < 45) return;
      last = now;
      spawn(btn, e.clientX, e.clientY, 4);
    });
  });
})();

// ===== mini chat da Tifa =====
(() => {
  const form = document.getElementById('chat-form');
  const input = document.getElementById('chat-input');
  const body = document.getElementById('chat-body');
  const suggest = document.getElementById('chat-suggest');
  if (!form || !body) return;

  const LINKEDIN = 'https://www.linkedin.com/in/evandro-tavares-154679330/';

const GH = 'https://github.com/Naoriky-VFX';
  const BSPA = 'https://github.com/Naoriky-VFX/BSPA';
  const SELENE_MK = 'https://marketplace.visualstudio.com/items?itemName=naoriky.selene';
  const CEREBRO = 'https://geralt.programer.site/cerebro';
  const ROBOS = 'https://geralt.programer.site/robos';

  // Cada assunto: palavras que contam ponto, a resposta, as próximas sugestões e (opcional) um link.
  const topics = {
    saudacao: {
      k: ['oi', 'ola', 'bom dia', 'boa tarde', 'boa noite', 'eai', 'e ai', 'opa', 'salve', 'hey', 'tudo bem'],
      r: 'Oi! Sou a Tifa 😊 Conheço os projetos do Evandro de perto: o Geralt com os robôs e o cérebro, a metodologia BSPA, a Selene, os bots de WhatsApp e os painéis. Por onde quer começar?',
      s: ['O que é o Geralt?', 'O que é a BSPA?', 'O que é a Selene?']
    },
    projetos: {
      k: ['exemplo', 'exemplos', 'case', 'cases', 'ja fez', 'já fez', 'portfolio', 'projetos', 'projeto', 'trabalhos', 'o que ele fez', 'o que voce faz', 'o que você faz'],
      r: 'Os principais: o Geralt, agente de IA para grupos com robôs e cérebro ao vivo; a BSPA, metodologia para equipes de agentes de IA; a Selene, agente de programação no VS Code; o atendente de UBS ligado ao e-SUS; o assistente de financiamento imobiliário; e a Tifa (eu!).',
      s: ['O que é o Geralt?', 'O que é a BSPA?', 'O que é a Selene?']
    },
    geralt: {
      k: ['geralt', 'rede neural', 'rna', 'neural', 'agente de grupo', 'como funciona o geralt'],
      r: 'O Geralt é o projeto mais pesado do Evandro: um agente de IA que conversa em grupos de WhatsApp como uma pessoa da turma. Ele decide sozinho quando entrar na conversa, lembra de cada pessoa, pesquisa na internet com a data certa, ouve e responde por áudio e lê imagem, vídeo e documento. Cada mensagem passa por uma equipe de 15 robôs, e dá para ver tudo isso ao vivo.',
      s: ['Como funcionam os robôs?', 'Como funciona o cérebro?', 'Quanto código tem?'],
      link: { t: 'Ver o Geralt trabalhando', u: '#ao-vivo' }
    },
    robos: {
      k: ['robo', 'robô', 'robos', 'robôs', 'robozinho', 'robozinhos', 'escritorio', 'escritório', 'como funcionam os robos', 'ver os robos'],
      r: 'Cada robô é uma etapa do pensamento do agente, e eles trabalham em sequência a cada mensagem. A Percepção recebe a mensagem e a Interpretação entende o que foi dito. Juízes decidem se vale responder e conferem o clima. A Memória lembra de cada pessoa e a Pesquisa busca o que falta. A Geração escreve, um Revisor confere e a Fala responde em texto ou voz. À noite, um robô de Reflexão revisa o dia e aprende. No escritório você vê quem está trabalhando, quem está de folga e até os robôs jogando entre uma mensagem e outra.',
      s: ['Como funciona o cérebro?', 'Mostra algum dado de conversa?', 'O que é o Geralt?'],
      link: { t: 'Abrir os robôs ao vivo', u: ROBOS }
    },
    cerebro: {
      k: ['cerebro', 'cérebro', 'ilustracao', 'ilustração', '3d', 'camadas', 'como funciona o cerebro', 'ver o cerebro'],
      r: 'O cérebro é o mapa neural do agente em 3D. Cada ponto numerado é uma camada do agente: entrada de áudio, compreensão, memória, pesquisa, juiz, geração de linguagem, voz, agenda e outras. Quando uma camada trabalha, o ponto dela acende e as ligações mostram o caminho que a mensagem fez. Dá para girar, aproximar e ver em tela cheia, e a legenda ao lado diz o que cada número faz.',
      s: ['Como funcionam os robôs?', 'Mostra algum dado de conversa?', 'O que é a BSPA?'],
      link: { t: 'Abrir o cérebro ao vivo', u: CEREBRO }
    },
    privacidade: {
      k: ['privacidade', 'dados', 'conversa', 'seguro', 'seguranca', 'segurança', 'lgpd', 'expor', 'mostra algum dado'],
      r: 'Não. As páginas públicas dos robôs e do cérebro mostram só contagens e o tipo de cada evento (recebeu, respondeu, pesquisou). Nunca aparece texto de conversa, nome, número ou grupo. O painel completo fica fechado, só para o dono.',
      s: ['Como funciona o cérebro?', 'Tem painel?', 'Contato']
    },
    tamanho: {
      k: ['quanto codigo', 'quanto código', 'linhas', 'tamanho', 'modulos', 'módulos', 'testes'],
      r: 'O projeto do Geralt tem cerca de 84 mil linhas de código, mais de 300 arquivos Python e cerca de 1.500 testes automáticos. Nisso entra o agente fiscal que acompanha o Geralt ao vivo, encontra falhas e sugere a correção.',
      s: ['Como funcionam os robôs?', 'O que é a BSPA?', 'Contato']
    },
    bspa: {
      k: ['bspa', 'familia bspa', 'família bspa', 'metodologia bspa', 'metodologia', 'metodo', 'método', 'como trabalha', 'processo'],
      r: 'A Metodologia BSPA é a que o Evandro criou para construir software com agentes de IA. São 12 metodologias: do agente sozinho, para trabalhos pequenos, até quatro IAs de empresas diferentes trabalhando juntas (Claude, Codex, Antigravity e OpenCode). Você escolhe o tipo e o tamanho do projeto e ela indica a metodologia. Sempre tem especificação antes do código, testes obrigatórios e revisão final antes da entrega. É código aberto, em português e inglês.',
      s: ['Como as IAs trabalham juntas?', 'Guiado ou autônomo?', 'Tem ferramenta?'],
      link: { t: 'Ver a BSPA no GitHub', u: BSPA }
    },
    bspa08: {
      k: ['08', 'metodo 08', 'método 08', '12', 'tres equipes', 'três equipes', 'quatro ias', 'codex', 'antigravity', 'opencode', 'trabalham juntas', 'multi ia', 'varias ias', 'várias ias'],
      r: 'Nas metodologias com várias IAs, o Claude Code com Opus é o líder: divide o projeto e entrega cada parte a uma equipe. Na 08 são Claude, Codex e Antigravity; na 12, Claude, Antigravity e OpenCode (que pode rodar com modelo grátis). Cada coordenador pode abrir os próprios subagentes. Antes de começar, um teste de prontidão confere se cada IA está respondendo. Cada equipe testa a própria parte, o Claude junta tudo e roda o teste de integração. No fim o Opus faz a revisão do projeto inteiro antes de entregar.',
      s: ['Guiado ou autônomo?', 'Tem ferramenta?', 'O que é a Selene?'],
      link: { t: 'Ver a BSPA no GitHub', u: BSPA }
    },
    categorias: {
      k: ['guiado', 'autonomo', 'autônomo', 'economia', 'categoria', 'categorias', 'cota', 'guiado ou autonomo'],
      r: 'Cada metodologia roda em quatro jeitos. No Guiado, você aprova o plano antes. No Guiado Economia é igual, gastando menos cota. No Autônomo, você descreve o objetivo e volta com o projeto pronto. O Autônomo Economia usa menos agentes ao mesmo tempo. Nos autônomos, a IA não para para pedir chave de API: deixa um lugar marcado, testa com simulação e no fim entrega a lista do que falta.',
      s: ['Como as IAs trabalham juntas?', 'Tem ferramenta?', 'Contato']
    },
    bspaferramenta: {
      k: ['ferramenta', 'terminal', 'bspa py', 'seletor', 'manual', 'pdf do bspa', 'tem ferramenta'],
      r: 'Tem. A BSPA vem com um seletor visual: você escolhe o tipo e o tamanho do projeto e ele indica a metodologia. Tem também uma ferramenta de terminal em Python que sugere a metodologia, confere o checkpoint de projetos longos, resume logs escondendo senhas e testa se o Codex, o Antigravity e o OpenCode estão respondendo. E um manual em PDF, em português e inglês.',
      s: ['Como as IAs trabalham juntas?', 'O que é a Selene?', 'Contato'],
      link: { t: 'Baixar no GitHub', u: BSPA }
    },
    selene: {
      k: ['selene', 'selene code', 'vs code', 'vscode', 'extensao', 'extensão', 'agente de codigo', 'agente de código', 'marketplace'],
      r: 'A Selene é um agente de programação com IA que roda no terminal e dentro do VS Code. Você pede em português; ela lê o projeto, planeja, escreve o código e roda os comandos e testes, sempre pedindo permissão antes. Tem dois modos: build, que faz o trabalho completo, e plan, que só analisa e planeja sem mexer em nada. Está publicada no Marketplace do VS Code como SELENE CODE.',
      s: ['Como instalo a Selene?', 'O que é a BSPA?', 'Contato'],
      link: { t: 'Instalar no VS Code', u: SELENE_MK }
    },
    seleneinstalar: {
      k: ['instalar', 'instalo', 'baixar', 'download', 'como instalo', 'como uso'],
      r: 'No VS Code, procure SELENE CODE na aba de extensões e clique em instalar. A extensão abre a Selene num painel do editor, já ligada ao projeto aberto. No terminal, o comando é sel. Tem versão para Windows, Linux e Docker.',
      s: ['O que é a Selene?', 'O que é a BSPA?', 'Contato'],
      link: { t: 'Página da Selene no Marketplace', u: SELENE_MK }
    },
    tifa: {
      k: ['tifa', 'quem e voce', 'quem é você', 'memoria viva', 'memória viva'],
      r: 'Eu sou a Tifa! No projeto de verdade, sou um agente de conversa para grupos que aprende sozinho sobre as pessoas: guardo o que descubro num grafo de fatos, calculo quando vale comentar uma notícia ou puxar assunto e falo por voz. Fui feita na mesma base dos outros bots. Aqui no portfólio, eu respondo sobre os projetos do Evandro.',
      s: ['O que é o Geralt?', 'Projetos', 'Contato']
    },
    bot: {
      k: ['bot', 'whatsapp', 'zap', 'atendimento', 'atendente', 'chatbot', 'telegram', 'discord', 'cliente'],
      r: 'Bot de WhatsApp é a especialidade da casa. Não é bot de menu engessado: é um agente autônomo que entende texto livre, ouve e responde por voz, lê PDF e imagem, lembra de cada cliente, marca na agenda e vai até a cobrança e a confirmação do pagamento. Sempre com painel para o dono acompanhar e mudar as respostas sem programador.',
      s: ['Ver demonstração', 'Saúde / UBS', 'Financiamento']
    },
    demo: {
      k: ['demonstracao', 'demonstração', 'video', 'vídeo', 'luna', 'ver funcionando', 'ao vivo', 'ver demonstracao'],
      r: 'Aqui mesmo na página, na seção de destaques, tem três vídeos: os robôs de um agente trabalhando, o cérebro girando e a Luna, uma atendente de clínica que responde por voz, lê exame em PDF, entende a foto de um pedido médico, marca dois horários e confirma o Pix. A Luna é uma demonstração ilustrativa, mas usa o mesmo motor dos bots reais.',
      s: ['Como funcionam os robôs?', 'Bot de WhatsApp', 'Contato'],
      link: { t: 'Ir para os vídeos', u: '#ao-vivo' }
    },
    voz: {
      k: ['voz', 'audio', 'áudio', 'fala', 'falar por voz', 'xtts', 'transcricao', 'transcrição'],
      r: 'Os bots ouvem áudio, transcrevem e entendem, e podem responder em áudio com voz própria. A voz pode ser gerada até no próprio servidor (XTTS), sem depender de serviço pago de fora.',
      s: ['IA local', 'Bot de WhatsApp', 'Contato']
    },
    financiamento: {
      k: ['financiamento', 'credito', 'crédito', 'banco', 'imovel', 'imóvel', 'correspondente', 'emprestimo', 'empréstimo'],
      r: 'Para crédito, o Evandro montou um assistente de correspondente bancário: atende cliente e corretor, faz a pré-análise pelas regras de cada banco, junta os documentos, envia aos bancos e acompanha até o contrato e o cartório. As regras de cada banco têm versão e validade, para nunca passar número velho ao cliente. Os indicadores ficam no Power BI.',
      s: ['Análise de dados', 'Tem painel?', 'Contato']
    },
    saude: {
      k: ['saude', 'saúde', 'ubs', 'sus', 'e-sus', 'esus', 'clinica', 'clínica', 'consulta', 'agenda', 'exame', 'medico', 'médico'],
      r: 'Na saúde tem o atendente de UBS ligado ao e-SUS APS: o paciente faz o cadastro, vê os horários que estão realmente livres e pede o agendamento pelo WhatsApp, e a equipe da UBS confirma tudo num painel próprio. O Evandro também já implantou e configurou o e-SUS numa UBS, então conhece o sistema por dentro.',
      s: ['Ver demonstração', 'Tem painel?', 'Contato']
    },
    painel: {
      k: ['painel', 'dashboard', 'dashboards', 'admin', 'relatorio', 'relatório', 'metricas', 'métricas', 'monitoramento', 'saas'],
      r: 'Todo projeto vem com painel: conversas ao vivo, relatórios, custos da IA, configurações, testes e backup, e o que mais o negócio pedir. Também faz SaaS completo, com login, licença, assinatura e pagamento.',
      s: ['Análise de dados', 'Site', 'Contato']
    },
    dados: {
      k: ['analise de dados', 'análise de dados', 'power bi', 'powerbi', 'bi', 'indicadores', 'analytics', 'kpi'],
      r: 'Ele transforma os dados do banco em indicadores para quem decide: consultas em SQL e MongoDB, tratamento com Python e painéis no Power BI. No assistente de financiamento, por exemplo, os indicadores de cada etapa ficam no Power BI.',
      s: ['Bancos de dados', 'Tem painel?', 'Contato']
    },
    bancos: {
      k: ['banco de dados', 'bancos de dados', 'postgres', 'postgresql', 'mongodb', 'mongo', 'mysql', 'sql', 'sqlite'],
      r: 'Trabalha com PostgreSQL, MySQL, SQLite e MongoDB, do desenho das tabelas às consultas e migrações. A escolha depende do projeto: PostgreSQL para sistemas com muitas regras, SQLite para coisas leves e MongoDB quando os dados mudam de formato.',
      s: ['Análise de dados', 'Experiência', 'Contato']
    },
    ialocal: {
      k: ['ia local', 'ollama', 'qwen', 'slm', 'llm local', 'comfyui', 'modelo local', 'sem nuvem', 'offline'],
      r: 'Além da IA na nuvem (Claude, Gemini, OpenAI), o Evandro roda modelos na própria máquina ou servidor quando o dado não pode sair de casa: Ollama com Qwen3, modelos pequenos (SLMs) para tarefas rápidas, voz com XTTS e geração de imagem e vídeo no ComfyUI.',
      s: ['Automação com n8n', 'Voz', 'Contato']
    },
    n8n: {
      k: ['n8n', 'automacao', 'automação', 'automatizar', 'fluxo', 'fluxos', 'integracao', 'integração', 'webhook'],
      r: 'Com o n8n ele liga bots, banco de dados, planilhas e APIs: filas, avisos, rotinas agendadas e integrações. Coisa que alguém fazia na mão todo dia vira um fluxo que roda sozinho.',
      s: ['IA local', 'Bot de WhatsApp', 'Contato']
    },
    ia: {
      k: ['ia', 'inteligencia', 'inteligência', 'agente', 'agentes', 'llm', 'rag', 'gpt', 'claude', 'gemini'],
      r: 'O Evandro trabalha com IA na nuvem e com IA local, e coordena equipes de agentes de código com a metodologia dele, a BSPA. Nos bots, a IA tem memória, ferramentas, pesquisa com data e juízes que conferem a resposta antes de enviar.',
      s: ['O que é a BSPA?', 'IA local', 'O que é o Geralt?']
    },
    observabilidade: {
      k: ['neural analytics', 'observabilidade de agentes', 'observabilidade',  'monitoramento', 'monitorar', 'diagnostico', 'diagnóstico', 'analytics', 'como acompanha os bots', 'erro do bot'],
      r: 'O Neural Analytics é o sistema de observabilidade que o Evandro criou para os bots dele. Ele acompanha em tempo real cada etapa do raciocínio do agente (o que entendeu, o que lembrou, o que pesquisou e por que respondeu daquele jeito) e mostra onde e por que um bot errou. Serve para qualquer bot da casa: atendimento, grupo ou clínica.',
      s: ['Como funcionam os robôs?', 'Tem painel?', 'Contato'],
      link: { t: 'Ver os agentes ao vivo', u: '#ao-vivo' }
    },
    site: {
      k: ['site', 'website', 'landing', 'pagina', 'página', 'loja', 'sistema web'],
      r: 'Faz sites e sistemas web sob medida, do design à publicação, com login, banco de dados, painel e integrações. Esta página aqui, por exemplo, é dele.',
      s: ['Tem painel?', 'Prazo', 'Contato']
    },
    app: {
      k: ['app', 'aplicativo', 'android', 'mobile', 'celular', 'windows', 'desktop'],
      r: 'Faz sim: app Android nativo em Kotlin, programa para Windows e versão web, todos falando com o mesmo servidor. O AIO Downloader é assim: três apps e um servidor de licenças com loja e atualizações assinadas.',
      s: ['Site', 'Prazo', 'Contato']
    },
    github: {
      k: ['github', 'codigo aberto', 'código aberto', 'open source', 'repositorio', 'repositório'],
      r: 'No GitHub estão a BSPA, a Selene e o portfólio, todos abertos. Os bots de clientes ficam com o código privado.',
      s: ['O que é a BSPA?', 'O que é a Selene?', 'Contato'],
      link: { t: 'Abrir o GitHub do Evandro', u: GH }
    },
    experiencia: {
      k: ['experiencia', 'experiência', 'anos', 'senior', 'sênior', 'quem e', 'quem é', 'evandro', 'curriculo', 'currículo', 'java', 'php', 'linguagem', 'linguagens', 'stack', 'carreira'],
      r: 'São mais de 20 anos programando. Começou por volta de 2004 com Java em servidores de jogo (L2J), sites e fóruns, com JavaScript, HTML, CSS e XML. Em 2017 abriu a NET&TEC e passou a fazer sistemas web completos. Desde 2023 trabalha com IA: agentes, bots autônomos e automação. Hoje usa principalmente Python, Node.js e TypeScript.',
      s: ['Projetos', 'O que é a BSPA?', 'Contato']
    },
    prazo: {
      k: ['prazo', 'quanto tempo', 'demora', 'entrega', 'quando fica pronto'],
      r: 'Depende do tamanho: uma automação simples sai em poucos dias; um bot com painel e integrações costuma levar de 2 a 6 semanas. Sempre com uma etapa de teste antes de ir para o ar.',
      s: ['Preço', 'Contato']
    },
    preco: {
      k: ['preco', 'preço', 'valor', 'custa', 'custo', 'quanto e', 'quanto é', 'orcamento', 'orçamento', 'investimento'],
      r: 'Cada projeto é orçado pelo escopo, sem surpresa no meio do caminho. Me conta o que você precisa que o Evandro monta a proposta.',
      s: ['Contato', 'Prazo']
    },
    contato: {
      k: ['contato', 'reuniao', 'reunião', 'contratar', 'linkedin', 'conversar', 'humano', 'pessoa', 'vaga', 'entrevista'],
      r: 'É só chamar o Evandro no LinkedIn, ele responde rápido 😉',
      s: ['Projetos', 'Experiência'],
      link: { t: 'Falar com o Evandro no LinkedIn', u: LINKEDIN }
    },
    obrigado: {
      k: ['obrigado', 'obrigada', 'valeu', 'vlw', 'show', 'top', 'massa', 'legal'],
      r: 'Imagina! Se quiser seguir a conversa, o Evandro te atende no LinkedIn.',
      s: ['Contato', 'O que é o Geralt?']
    }
  };

  // Sugestões que têm nome diferente do assunto.
  const chips = {
    'Bot de WhatsApp': 'bot', 'Projetos': 'projetos', 'Exemplos reais': 'projetos', 'O que é o Geralt?': 'geralt',
    'Como funcionam os robôs?': 'robos', 'Como funciona o cérebro?': 'cerebro', 'Mostra algum dado de conversa?': 'privacidade',
    'Quanto código tem?': 'tamanho', 'O que é a BSPA?': 'bspa', 'Como as IAs trabalham juntas?': 'bspa08', 'Guiado ou autônomo?': 'categorias',
    'Tem ferramenta?': 'bspaferramenta', 'O que é a Selene?': 'selene', 'Como instalo a Selene?': 'seleneinstalar',
    'Ver demonstração': 'demo', 'Voz': 'voz', 'IA local': 'ialocal', 'Automação com n8n': 'n8n', 'Análise de dados': 'dados',
    'Bancos de dados': 'bancos', 'Neural Analytics': 'observabilidade', 'Financiamento': 'financiamento', 'Saúde / UBS': 'saude', 'Tem painel?': 'painel',
    'Site': 'site', 'Prazo': 'prazo', 'Preço': 'preco', 'Contato': 'contato', 'Experiência': 'experiencia'
  };

  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  const pick = (text) => {
    const clean = ` ${norm(text).replace(/[^a-z0-9\s-]/g, ' ')} `;
    let best = null, bestScore = 0;
    for (const [id, t] of Object.entries(topics)) {
      let score = 0;
      for (const k of t.k) {
        const kk = norm(k);
        if (clean.includes(` ${kk} `)) score += kk.includes(' ') ? 3 : 2;
        else if (kk.length > 4 && clean.includes(kk)) score += 1;
      }
      if (score > bestScore) { best = id; bestScore = score; }
    }
    return best;
  };

  const now = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const scroll = () => { body.scrollTop = body.scrollHeight; };

  const add = (text, who, link) => {
    const el = document.createElement('div');
    el.className = `msg ${who}`;
    const p = document.createElement('p');
    p.textContent = text;
    el.appendChild(p);
    if (link) {
      const a = document.createElement('a');
      a.href = link.u;
      if (!link.u.startsWith('#')) { a.target = '_blank'; a.rel = 'noreferrer'; }
      a.className = 'chat-link';
      a.textContent = link.u.startsWith('#') ? `${link.t} ↓` : `${link.t} ↗`;
      el.appendChild(a);
    }
    const time = document.createElement('time');
    time.textContent = now();
    el.appendChild(time);
    body.appendChild(el);
    scroll();
    return el;
  };

  const setChips = (list) => {
    if (!suggest) return;
    suggest.innerHTML = '';
    list.forEach((label) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', () => send(label, chips[label]));
      suggest.appendChild(b);
    });
  };

  const respond = (text, forced) => {
    const id = forced || pick(text);
    const t = id ? topics[id] : null;
    const typing = document.createElement('div');
    typing.className = 'msg bot typing';
    typing.innerHTML = '<span></span><span></span><span></span>';
    body.appendChild(typing);
    scroll();
    const reply = t ? t.r : 'Essa eu ainda não sei responder 😅 Eu falo dos projetos do Evandro (Geralt, robôs, cérebro, BSPA, Selene, bots e painéis), da experiência dele, de prazo e de contato. Escolhe uma opção abaixo ou chama ele no LinkedIn.';
    const delay = Math.min(1900, 600 + reply.length * 6);
    setTimeout(() => {
      typing.remove();
      add(reply, 'bot', t && t.link);
      setChips(t ? t.s : ['Projetos', 'O que é o Geralt?', 'Contato']);
    }, delay);
  };

  function send(text, forced) {
    const value = text.trim();
    if (!value) return;
    add(value, 'user');
    input.value = '';
    respond(value, forced);
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); send(input.value); });
  setChips(['O que é o Geralt?', 'O que é a BSPA?', 'O que é a Selene?']);
})();

// ===== compartilhar =====
(function () {
  var btn = document.getElementById('share-btn');
  var modal = document.getElementById('share-modal');
  if (!btn || !modal) return;
  var feedback = document.getElementById('share-feedback');
  var URL_SITE = 'https://portfolio.programer.site/';

  function openModal() {
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = '';
  }
  function say(msg) {
    if (!feedback) return;
    feedback.textContent = msg;
    setTimeout(function () { feedback.textContent = ''; }, 2600);
  }

  function shareNative() {
    if (!navigator.share) return Promise.resolve(false);
    return navigator.share({ text: URL_SITE })
      .then(function () { return true; })
      .catch(function (err) {
        if (err && err.name === 'AbortError') return true;
        return navigator.share({ url: URL_SITE })
          .then(function () { return true; })
          .catch(function () { return false; });
      });
  }

  btn.addEventListener('click', function () {
    shareNative().then(function (ok) { if (!ok) openModal(); });
  });

  modal.querySelector('.share-close').addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  var webs = {
    whatsapp: 'https://wa.me/?text=' + encodeURIComponent(URL_SITE),
    telegram: 'https://t.me/share/url?url=' + encodeURIComponent(URL_SITE),
    facebook: 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(URL_SITE),
    x: 'https://twitter.com/intent/tweet?url=' + encodeURIComponent(URL_SITE),
    linkedin: 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(URL_SITE)
  };

  Array.prototype.forEach.call(modal.querySelectorAll('[data-share]'), function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      var kind = el.dataset.share;
      if (kind === 'copy' || kind === 'instagram') {
        navigator.clipboard.writeText(URL_SITE).then(function () {
          say(kind === 'instagram' ? 'Link copiado - cole no Instagram' : 'Link copiado!');
        }).catch(function () { say('Copie: ' + URL_SITE); });
        return;
      }
      if (kind === 'native') {
        shareNative().then(function (ok) { if (!ok) say('Compartilhamento do sistema indisponivel'); });
        return;
      }
      shareNative().then(function (ok) {
        if (!ok && webs[kind]) window.open(webs[kind], '_blank');
      });
    });
  });
})();

// Vídeos do "ao vivo": respeita quem pediu menos movimento
if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.querySelectorAll('.live-card video[autoplay]').forEach(function (v) { v.removeAttribute('autoplay'); v.pause(); v.setAttribute('controls', ''); });
}

// Google Analytics só depois do "Aceitar" (LGPD)
(function () {
  var TAG = 'GTM-PKP4CPXN', KEY = 'cookie-consent';
  var bar = document.getElementById('cookie-bar');
  function ler() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function gravar(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function carregarGA() {
    if (window.__gaOn) return; window.__gaOn = true;
    var s = document.createElement('script'); s.async = true;
    s.src = 'https://www.googletagmanager.com/gtm.js?id=' + TAG;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
  }
  var escolha = ler();
  if (escolha === 'yes') carregarGA();
  else if (!escolha && bar) bar.hidden = false;
  if (bar) bar.addEventListener('click', function (e) {
    var b = e.target.closest('[data-consent]'); if (!b) return;
    gravar(b.dataset.consent); bar.hidden = true;
    if (b.dataset.consent === 'yes') carregarGA();
  });
  var reabrir = document.getElementById('cookie-reopen');
  if (reabrir && bar) reabrir.addEventListener('click', function (e) { e.preventDefault(); bar.hidden = false; });
})();
