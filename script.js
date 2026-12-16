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

// ===== mini chat da Tifa (demo) =====
(() => {
  const form = document.getElementById('chat-form');
  const input = document.getElementById('chat-input');
  const body = document.getElementById('chat-body');
  const suggest = document.getElementById('chat-suggest');
  if (!form || !body) return;

  const LINKEDIN = 'https://www.linkedin.com/in/evandro-tavares-154679330/';

  // Cada assunto: palavras que contam ponto, a resposta, as próximas sugestões e (opcional) um link.
  const topics = {
    saudacao: {
      k: ['oi', 'ola', 'bom dia', 'boa tarde', 'boa noite', 'eai', 'e ai', 'opa', 'salve', 'hey'],
      r: 'Oi! Sou a Tifa 😊 Posso te mostrar o que o Evandro constrói: agentes de IA, bots com painel, dashboards, SaaS e sites. Por onde quer começar?',
      s: ['Bot de WhatsApp', 'O que é o Geralt?', 'Experiência']
    },
    bot: {
      k: ['bot', 'whatsapp', 'zap', 'atendimento', 'atendente', 'chatbot', 'telegram', 'discord', 'cliente'],
      r: 'Bot de WhatsApp é a especialidade da casa. Não é bot de menu engessado: é um agente de IA que entende texto livre, lê documento, foto e áudio, consulta o teu sistema e passa para uma pessoa quando precisa. E sempre vem com painel para você acompanhar as conversas e mudar as respostas sem programador.',
      s: ['Exemplos reais', 'Tem painel?', 'Prazo']
    },
    exemplos: {
      k: ['exemplo', 'exemplos', 'case', 'cases', 'cliente real', 'ja fez', 'já fez', 'portfolio', 'projetos', 'projeto'],
      r: 'Alguns no ar ou em construção: um atendente de UBS integrado ao e-SUS (o paciente marca pelo WhatsApp e a equipe confirma no painel), um assistente de financiamento imobiliário que vai da pré-análise de crédito até o cartório, e o Geralt, um agente com rede neural que dá para ver funcionando.',
      s: ['O que é o Geralt?', 'Financiamento', 'Saúde / UBS']
    },
    geralt: {
      k: ['geralt', 'rede neural', 'rna', 'cerebro', 'cérebro', 'robo', 'robô', 'robos', 'nos', 'nós', 'neural'],
      r: 'O Geralt é o projeto mais pesado do Evandro: um agente que conversa em grupos como uma pessoa, decide sozinho quando falar, lembra de cada um, pesquisa, manda áudio e lê imagem. Cada etapa do pensamento dele é um nó de uma rede neural que acende ao vivo. São mais de 150 mil linhas e um painel completo de monitoramento.',
      s: ['Ver o cérebro', 'Ver os robôs', 'Tem painel?'],
      link: { t: 'Abrir o cérebro do Geralt', u: 'https://geralt.programer.site/cerebro' }
    },
    cerebro: {
      k: ['ver o cerebro', 'ver o cérebro'],
      r: 'Lá você vê as camadas do pensamento dele acendendo uma a uma a cada mensagem, com dados reais e anônimos.',
      s: ['Ver os robôs', 'Experiência'],
      link: { t: 'geralt.programer.site/cerebro', u: 'https://geralt.programer.site/cerebro' }
    },
    robos: {
      k: ['ver os robos', 'ver os robôs'],
      r: 'Nessa visão cada parte do cérebro é um robozinho: quando uma mensagem chega, eles trabalham em sequência até a resposta sair.',
      s: ['Ver o cérebro', 'Contato'],
      link: { t: 'geralt.programer.site/robos', u: 'https://geralt.programer.site/robos' }
    },
    financiamento: {
      k: ['financiamento', 'credito', 'crédito', 'banco', 'imovel', 'imóvel', 'correspondente', 'emprestimo', 'empréstimo'],
      r: 'Para crédito, o Evandro montou um assistente de correspondente bancário: atende cliente e corretor, faz a pré-análise, junta os documentos, envia aos bancos e acompanha até o contrato. As regras de cada banco têm versão e validade, para nunca passar número velho ao cliente.',
      s: ['Tem painel?', 'Prazo', 'Contato']
    },
    saude: {
      k: ['saude', 'saúde', 'ubs', 'sus', 'e-sus', 'esus', 'clinica', 'clínica', 'consulta', 'agenda', 'exame', 'medico', 'médico'],
      r: 'Na saúde tem o atendente de UBS ligado ao e-SUS: confere o cadastro do paciente, mostra os horários que estão realmente livres, registra o pedido e encaminha exames em PDF ou foto para o profissional certo. A atendente confirma tudo num painel.',
      s: ['Tem painel?', 'Prazo', 'Contato']
    },
    painel: {
      k: ['painel', 'dashboard', 'dashboards', 'admin', 'relatorio', 'relatório', 'metricas', 'métricas', 'monitoramento', 'saas'],
      r: 'Todo projeto vem com painel: conversas ao vivo, relatórios, configurações e o que mais o negócio pedir. Também faço SaaS completo, com login, licença, assinatura e pagamento.',
      s: ['Site', 'Prazo', 'Contato']
    },
    site: {
      k: ['site', 'website', 'landing', 'pagina', 'página', 'loja', 'sistema web'],
      r: 'Faço sites e sistemas web sob medida, do design à publicação: com login, banco de dados, painel e integrações. Esta página aqui, por exemplo, é dele.',
      s: ['Tem painel?', 'Prazo', 'Contato']
    },
    app: {
      k: ['app', 'aplicativo', 'android', 'mobile', 'celular', 'windows', 'desktop'],
      r: 'Faz sim: app Android nativo em Kotlin, programa para Windows e versão web, todos falando com o mesmo servidor. O AIO Downloader é assim: três apps, um servidor de licenças com loja e atualizações assinadas.',
      s: ['Site', 'Prazo', 'Contato']
    },
    ia: {
      k: ['ia', 'inteligencia', 'inteligência', 'agente', 'agentes', 'llm', 'rag', 'gpt', 'claude', 'gemini', 'ia local', 'automacao', 'automação', 'automatizar'],
      r: 'O Evandro trabalha com IA na nuvem (Claude, Gemini, OpenAI) e com IA rodando no próprio servidor, quando o dado não pode sair de casa. Também coordena equipes de agentes de código com uma metodologia própria, a BSPA.',
      s: ['O que é a BSPA?', 'O que é o Geralt?', 'Contato']
    },
    bspa: {
      k: ['bspa', 'metodologia', 'metodo', 'método', 'processo', 'como trabalha'],
      r: 'A BSPA é a metodologia criada pelo Evandro para trabalhar com agentes de IA: oito métodos, dos guiados aos 100% autônomos, que vão até o fim sem interromper ninguém, mais modos em que um agente lidera outros de empresas diferentes. Sempre com especificação antes do código e auditoria antes da entrega.',
      s: ['Prazo', 'Experiência', 'Contato']
    },
    experiencia: {
      k: ['experiencia', 'experiência', 'anos', 'senior', 'sênior', 'quem e', 'quem é', 'evandro', 'curriculo', 'currículo', 'java', 'php', 'linguagem', 'linguagens', 'stack'],
      r: 'São mais de 20 anos de desenvolvimento. Começou com Java em servidores de jogo online (L2J), passou por toda a família PHP, MySQL, SQL e front-end, e hoje trabalha com Python, Node, Kotlin e IA aplicada. É full stack de ponta a ponta.',
      s: ['Exemplos reais', 'O que é a BSPA?', 'Contato']
    },
    prazo: {
      k: ['prazo', 'tempo', 'quanto tempo', 'demora', 'entrega', 'quando fica pronto'],
      r: 'Depende do tamanho: uma automação simples sai em poucos dias; um bot com painel e integrações costuma levar de 2 a 6 semanas. Sempre com uma etapa de teste antes de ir para o ar.',
      s: ['Preço', 'Contato']
    },
    preco: {
      k: ['preco', 'preço', 'valor', 'custa', 'custo', 'quanto e', 'quanto é', 'orcamento', 'orçamento', 'investimento'],
      r: 'Cada projeto é orçado pelo escopo, sem surpresa no meio do caminho. Me conta o que você precisa que o Evandro monta a proposta.',
      s: ['Contato', 'Prazo']
    },
    contato: {
      k: ['contato', 'falar', 'reuniao', 'reunião', 'contratar', 'linkedin', 'conversar', 'humano', 'pessoa'],
      r: 'É só chamar o Evandro no LinkedIn, ele responde rápido 😉',
      s: ['Exemplos reais', 'Experiência'],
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
    'Bot de WhatsApp': 'bot', 'Exemplos reais': 'exemplos', 'O que é o Geralt?': 'geralt', 'Ver o cérebro': 'cerebro',
    'Ver os robôs': 'robos', 'Financiamento': 'financiamento', 'Saúde / UBS': 'saude', 'Tem painel?': 'painel',
    'Site': 'site', 'Prazo': 'prazo', 'Preço': 'preco', 'Contato': 'contato', 'Experiência': 'experiencia',
    'O que é a BSPA?': 'bspa'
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
      a.target = '_blank';
      a.rel = 'noreferrer';
      a.className = 'chat-link';
      a.textContent = `${link.t} ↗`;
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
    const reply = t ? t.r : 'Essa eu não sei responder por aqui 😅 Nesta demonstração eu falo de bots, painéis, sites, apps, IA, os projetos do Evandro, prazo e contato. Escolhe uma das opções abaixo ou chama ele no LinkedIn.';
    const delay = Math.min(1900, 600 + reply.length * 6);
    setTimeout(() => {
      typing.remove();
      add(reply, 'bot', t && t.link);
      setChips(t ? t.s : ['Bot de WhatsApp', 'Exemplos reais', 'Contato']);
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
  setChips(['Bot de WhatsApp', 'O que é o Geralt?', 'Experiência']);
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
