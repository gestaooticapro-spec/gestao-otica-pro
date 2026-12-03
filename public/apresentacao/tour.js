(() => {
  const siteHeader = document.getElementById('site-header');
  const main = document.querySelector('main');
  const service = document.querySelector('.demo-card.service');
  const empty = document.querySelector('.demo-card.empty');
  const blue = document.getElementById('blue-guide');
  const gold = document.getElementById('gold-guide');
  const layer = document.querySelector('.guide-lines');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let scheduled = false;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function updateHeaderState() {
    if (siteHeader) {
      siteHeader.classList.toggle('is-scrolled', scrollY > 40);
    }
  }

  function createTour(sectionEl, config) {
    if (!sectionEl) return null;
    const shot = sectionEl.querySelector('.tour-shot');
    const shotImage = sectionEl.querySelector('.tour-image');
    const highlights = [...sectionEl.querySelectorAll('.tour-highlight')];
    const labels = highlights.map(el => el.querySelector('.highlight-label'));
    const arrival = sectionEl.querySelector('.arrival-glow');
    const messages = [...sectionEl.querySelectorAll('.tour-message')];
    const stories = [...sectionEl.querySelectorAll('.story')];
    const hint = sectionEl.querySelector('.tour-hint');
    const stepLabel = sectionEl.querySelector('[data-step-label]');
    const progressBar = sectionEl.querySelector('.tour-progress span');
    let activeBlock = 0;

    function updateInteractiveState(cuedBlock) {
      messages.forEach((msg, index) => msg.classList.toggle('active', index === activeBlock));
      stories.forEach((story, index) => story.classList.toggle('active', index + 1 === activeBlock));
      if (hint) hint.classList.toggle('active', activeBlock === 0);
      highlights.forEach((highlight, index) => {
        const block = index + 1;
        const isSelected = block === activeBlock;
        highlight.classList.toggle('active', isSelected);
        highlight.classList.toggle('is-cued', activeBlock === 0 && block === cuedBlock);
        highlight.setAttribute('aria-pressed', String(isSelected));
      });
      if (stepLabel) {
        stepLabel.textContent = config.stepNames[activeBlock] || 'Visão geral';
      }
      if (!reduce.matches && shot) {
        shot.style.transform = config.frames[activeBlock] || config.frames[0];
      }
    }

    highlights.forEach((highlight, index) => {
      highlight.addEventListener('click', () => {
        const block = index + 1;
        activeBlock = activeBlock === block ? 0 : block;
        requestRender();
      });
    });

    function resetIfActive() {
      if (activeBlock !== 0) {
        activeBlock = 0;
        return true;
      }
      return false;
    }

    function update() {
      const tr = sectionEl.getBoundingClientRect();
      const travel = Math.max(1, sectionEl.offsetHeight - innerHeight);
      const p = clamp(-tr.top / travel, 0, 1);
      if (progressBar) {
        progressBar.style.width = `${p * 100}%`;
      }
      if (tr.bottom < -40 || tr.top > innerHeight + 40) {
        activeBlock = 0;
      }
      const inDwell = tr.top <= innerHeight * 0.2 && tr.bottom >= innerHeight * 0.65;
      let cuedBlock = 0;
      if (activeBlock === 0 && inDwell && p >= 0.08 && p <= 0.90) {
        const idx = Math.floor(((p - 0.08) / 0.82) * config.blocks.length);
        cuedBlock = clamp(idx + 1, 1, config.blocks.length);
      }

      if (arrival) {
        arrival.classList.toggle(
          'active',
          tr.top < innerHeight * 0.4 && tr.bottom > innerHeight * 0.4 && activeBlock === 0 && p < 0.22
        );
      }
      updateInteractiveState(cuedBlock);

      if (shot && shotImage) {
        const imageWidth = shotImage.naturalWidth || config.naturalWidth;
        const imageHeight = shotImage.naturalHeight || config.naturalHeight;
        const scale = Math.max(shot.clientWidth / imageWidth, shot.clientHeight / imageHeight);
        const left = (shot.clientWidth - imageWidth * scale) / 2;
        const topOffset = (shot.clientHeight - imageHeight * scale) / 2;
        shot.style.setProperty('--shot-scale', String(scale));
        config.blocks.forEach(({ box: [bx, by, bw, bh], label }, i) => {
          const el = highlights[i];
          if (!el) return;
          el.style.left = `${left + bx * scale}px`;
          el.style.top = `${topOffset + by * scale}px`;
          el.style.width = `${bw * scale}px`;
          el.style.height = `${bh * scale}px`;
          const labelEl = labels[i];
          if (labelEl) {
            labelEl.style.left = `${(label.cx - bx) * scale}px`;
            labelEl.style.top = `${(label.cy - by) * scale}px`;
            labelEl.style.minWidth = `${label.w * scale}px`;
            labelEl.style.height = `${label.h * scale}px`;
          }
        });
      }

      return { tr, shot };
    }

    return { update, resetIfActive };
  }

  const serviceTour = createTour(document.getElementById('atendimento-tour'), {
    naturalWidth: 1920,
    naturalHeight: 1080,
    stepNames: ['Visão geral', 'Pré-Venda', 'Vendas', 'Retorno', 'Apoio Operacional'],
    blocks: [
      { box: [482, 236, 404, 266], label: { cx: 683, cy: 262, w: 192, h: 38 } },
      { box: [482, 496, 404, 260], label: { cx: 683, cy: 520, w: 164, h: 36 } },
      { box: [1034, 236, 404, 380], label: { cx: 1235, cy: 263, w: 178, h: 38 } },
      { box: [514, 772, 892, 174], label: { cx: 959, cy: 798.5, w: 268, h: 36 } }
    ],
    frames: [
      'translate(-50%, -50%) perspective(1400px) rotateX(2deg) rotateY(-7deg) scale(1)',
      'translate(-50%, -50%) perspective(1400px) rotateX(1deg) rotateY(-5deg) scale(1.16) translate(5%, 5%)',
      'translate(-50%, -50%) perspective(1400px) rotateX(1deg) rotateY(-4deg) scale(1.16) translate(5%, -2%)',
      'translate(-50%, -50%) perspective(1400px) rotateX(1deg) rotateY(2deg) scale(1.16) translate(-8%, 1%)',
      'translate(-50%, -50%) perspective(1400px) rotateX(2deg) rotateY(-2deg) scale(1.14) translate(0%, -12%)'
    ]
  });

  const emptyTour = createTour(document.getElementById('loja-vazia-tour'), {
    naturalWidth: 1916,
    naturalHeight: 1066,
    stepNames: ['Visão geral', 'Financeiro', 'Pontos de Atenção', 'Estoque & Produtos', 'Gestão & CRM', 'Radar Operacional'],
    blocks: [
      { box: [320, 134, 265, 362], label: { cx: 440, cy: 168.5, w: 206, h: 36 } },
      { box: [320, 522, 265, 322], label: { cx: 452, cy: 557, w: 232, h: 36 } },
      { box: [610, 134, 266, 710], label: { cx: 743, cy: 169, w: 232, h: 36 } },
      { box: [901, 134, 266, 710], label: { cx: 1024, cy: 168, w: 208, h: 36 } },
      { box: [1198, 134, 404, 770], label: { cx: 1348, cy: 168.5, w: 264, h: 36 } }
    ],
    frames: [
      'translate(-50%, -50%) perspective(1400px) rotateX(2deg) rotateY(-5deg) scale(1)',
      'translate(-50%, -50%) perspective(1400px) rotateX(1deg) rotateY(-3deg) scale(1.22) translate(16%, 11%)',
      'translate(-50%, -50%) perspective(1400px) rotateX(1deg) rotateY(-3deg) scale(1.22) translate(16%, -11%)',
      'translate(-50%, -50%) perspective(1400px) rotateX(1deg) rotateY(-2deg) scale(1.16) translate(6%, 0%)',
      'translate(-50%, -50%) perspective(1400px) rotateX(1deg) rotateY(1deg) scale(1.16) translate(-4%, 0%)',
      'translate(-50%, -50%) perspective(1400px) rotateX(1deg) rotateY(3deg) scale(1.16) translate(-14%, -2%)'
    ]
  });

  addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const changedService = serviceTour && serviceTour.resetIfActive();
    const changedEmpty = emptyTour && emptyTour.resetIfActive();
    if (changedService || changedEmpty) {
      requestRender();
    }
  });

  const osSection = document.getElementById('acompanhamento-os');
  const osBgs = osSection ? [...osSection.querySelectorAll('.os-bg')] : [];
  const osScenes = osSection ? [...osSection.querySelectorAll('.os-scene')] : [];
  const osPills = osSection ? [...osSection.querySelectorAll('.os-pill')] : [];
  const osProgress = osSection ? osSection.querySelector('.os-progress span') : null;

  function updateOsShowcase() {
    if (!osSection) return;
    const osRect = osSection.getBoundingClientRect();
    const osTravel = Math.max(1, osSection.offsetHeight - innerHeight);
    const osP = clamp(-osRect.top / osTravel, 0, 1);
    const activeOs = osP >= 0.48 ? 1 : 0;
    osBgs.forEach((bg, idx) => bg.classList.toggle('active', idx === activeOs));
    osScenes.forEach((sceneEl, idx) => sceneEl.classList.toggle('active', idx === activeOs));
    osPills.forEach((pill, idx) => pill.classList.toggle('active', idx === activeOs));
    if (osProgress) {
      osProgress.style.width = `${osP * 100}%`;
    }
  }

  osPills.forEach((pill, idx) => {
    pill.addEventListener('click', () => {
      if (!osSection) return;
      const osTravel = Math.max(1, osSection.offsetHeight - innerHeight);
      const sectionTop = osSection.getBoundingClientRect().top + scrollY;
      const targetY = sectionTop + (idx === 0 ? 0.12 : 0.72) * osTravel;
      scrollTo({ top: targetY, behavior: reduce.matches ? 'auto' : 'smooth' });
    });
  });

  function render() {
    scheduled = false;
    updateHeaderState();
    updateOsShowcase();

    const serviceState = serviceTour ? serviceTour.update() : null;
    const emptyState = emptyTour ? emptyTour.update() : null;

    if (!main || !service || !empty || !blue || !gold || !layer || !serviceState) return;

    const mr = main.getBoundingClientRect();
    const sr = service.getBoundingClientRect();
    const er = empty.getBoundingClientRect();
    const tr = serviceState.tr;
    const w = main.clientWidth;
    const height = main.scrollHeight;
    layer.setAttribute('viewBox', `0 0 ${w} ${height}`);
    layer.setAttribute('height', height);

    const sx = sr.left + sr.width / 2 - mr.left;
    const sy = sr.bottom - mr.top;
    const ex = er.left + er.width / 2 - mr.left;
    const ey = er.bottom - mr.top;
    const top = tr.top - mr.top;
    const shotRect = serviceState.shot.getBoundingClientRect();
    const joinX = shotRect.left - mr.left;
    const marginX = w < 800 ? w - 18 : w - 32;
    const targetY = top + shotRect.top - Math.max(tr.top, 0);

    blue.setAttribute('d', `M ${sx} ${sy} C ${sx} ${sy + 100}, ${joinX} ${top - 120}, ${joinX} ${targetY}`);

    if (emptyState && emptyState.shot) {
      const emptyTr = emptyState.tr;
      const emptyShotRect = emptyState.shot.getBoundingClientRect();
      const emptyTop = emptyTr.top - mr.top;
      const emptyJoinX = emptyShotRect.right - mr.left;
      const emptyTargetY = emptyTop + emptyShotRect.top - Math.max(emptyTr.top, 0);
      gold.setAttribute(
        'd',
        `M ${ex} ${ey} C ${ex} ${ey + 100}, ${marginX} ${top - 120}, ${marginX} ${top + 20} L ${marginX} ${emptyTop - 120} C ${marginX} ${emptyTop - 40}, ${emptyJoinX} ${emptyTargetY - 90}, ${emptyJoinX} ${emptyTargetY}`
      );
    } else {
      gold.setAttribute('d', `M ${ex} ${ey} C ${ex} ${ey + 100}, ${marginX} ${top - 120}, ${marginX} ${top + 20} L ${marginX} ${height - 40}`);
    }

    const blueRevealed = clamp((innerHeight * 1.05 - tr.top) / (innerHeight * 0.85), 0, 1);
    const goldRevealed = emptyState
      ? clamp((innerHeight * 1.05 - tr.top) / Math.max(1, emptyState.tr.top - tr.top + innerHeight * 0.8), 0, 1)
      : blueRevealed;

    [
      [blue, blueRevealed],
      [gold, goldRevealed]
    ].forEach(([path, ratio]) => {
      const len = path.getTotalLength();
      path.style.strokeDasharray = String(len);
      path.style.strokeDashoffset = reduce.matches ? '0' : String(len * (1 - ratio));
    });
  }

  const aiSection = document.getElementById('pergunte-ia');
  if (aiSection) {
    const aiLog = aiSection.querySelector('[data-ai-log]');
    const aiBody = aiSection.querySelector('[data-ai-body]');
    const aiEmpty = aiSection.querySelector('[data-ai-empty]');
    const aiAlert = aiSection.querySelector('[data-ai-alert]');
    const aiQuota = aiSection.querySelector('[data-ai-quota]');
    const aiFootnote = aiSection.querySelector('[data-ai-footnote]');
    const aiForm = aiSection.querySelector('[data-ai-form]');
    const aiInput = aiSection.querySelector('[data-ai-input]');
    const aiSend = aiSection.querySelector('[data-ai-send]');
    const aiReset = aiSection.querySelector('[data-ai-reset]');
    const aiSuggestions = [...aiSection.querySelectorAll('[data-ai-suggest]')];
    const aiGrid = aiSection.querySelector('.ai-grid');
    const aiNote = aiSection.querySelector('.thesis-note');
    const aiComposer = aiSection.querySelector('.ai-composer');
    const aiArrow = aiSection.querySelector('#ai-try-arrow');
    const aiArrowShaft = aiSection.querySelector('[data-ai-arrow-shaft]');
    const aiArrowHead = aiSection.querySelector('[data-ai-arrow-head]');
    const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
    let history = [];
    let remaining = 3;
    let loading = false;
    let loadingEl = null;

    function updateAiArrow() {
      if (!aiGrid || !aiNote || !aiComposer || !aiArrow || !aiArrowShaft || !aiArrowHead || innerWidth <= 960) return;
      const gridRect = aiGrid.getBoundingClientRect();
      const noteRect = aiNote.getBoundingClientRect();
      const compRect = aiComposer.getBoundingClientRect();
      if (!gridRect.width || !gridRect.height || compRect.left <= noteRect.left + 40) return;

      aiArrow.setAttribute('viewBox', `0 0 ${Math.round(gridRect.width)} ${Math.round(gridRect.height)}`);
      const x1 = (noteRect.left - gridRect.left) + Math.min(46, noteRect.width * 0.14);
      const y1 = (noteRect.bottom - gridRect.top) + 10;
      const x2 = (compRect.left - gridRect.left) - 10;
      const y2 = (compRect.top - gridRect.top) + compRect.height * 0.52;

      const dx = x2 - x1;
      const dipY = Math.max(y1 + 42, y2 + 44);
      const cx1 = x1 + dx * 0.14;
      const cy1 = dipY + 14;
      const cx2 = x1 + dx * 0.62;
      const cy2 = y2 + 12;

      aiArrowShaft.setAttribute(
        'd',
        `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`
      );

      const angle = Math.atan2(y2 - cy2, x2 - cx2);
      const w1x = x2 - 15 * Math.cos(angle - 0.46);
      const w1y = y2 - 15 * Math.sin(angle - 0.46);
      const w2x = x2 - 14 * Math.cos(angle + 0.54);
      const w2y = y2 - 14 * Math.sin(angle + 0.54);

      aiArrowHead.setAttribute(
        'd',
        `M ${w1x.toFixed(1)} ${w1y.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${w2x.toFixed(1)} ${w2y.toFixed(1)}`
      );

      const shaftLen = Math.ceil(aiArrowShaft.getTotalLength()) + 6;
      const headLen = Math.ceil(aiArrowHead.getTotalLength()) + 4;
      aiArrowShaft.style.setProperty('--shaft-len', String(shaftLen));
      aiArrowHead.style.setProperty('--head-len', String(headLen));
    }

    function syncQuotaUI() {
      if (aiQuota) {
        aiQuota.textContent = `${remaining} de 3 restantes`;
      }
      const exhausted = remaining <= 0;
      if (aiInput) aiInput.disabled = loading || exhausted;
      if (aiSend) aiSend.disabled = loading || exhausted || !(aiInput && aiInput.value.trim());
      aiSuggestions.forEach(btn => {
        btn.disabled = loading || exhausted;
      });
      if (aiFootnote) {
        aiFootnote.textContent = exhausted
          ? 'Você atingiu o limite de 3 perguntas desta prévia.'
          : 'Você pode continuar no mesmo assunto. Limite de 3 perguntas nesta prévia.';
      }
    }

    function showAlert(msg) {
      if (!aiAlert) return;
      if (!msg) {
        aiAlert.hidden = true;
        aiAlert.textContent = '';
      } else {
        aiAlert.hidden = false;
        aiAlert.textContent = msg;
      }
    }

    function appendFormattedText(container, text) {
      const parts = text.split(/(\*\*[^*\n]+\*\*)/g);
      parts.forEach(part => {
        if (part.startsWith('**') && part.endsWith('**')) {
          const strong = document.createElement('strong');
          strong.textContent = part.slice(2, -2);
          container.appendChild(strong);
        } else {
          container.appendChild(document.createTextNode(part));
        }
      });
    }

    function appendBubble(role, text, screens) {
      if (!aiLog) return;
      if (aiEmpty) aiEmpty.hidden = true;
      const bubble = document.createElement('div');
      bubble.className = `ai-bubble ${role === 'user' ? 'ai-bubble--user' : 'ai-bubble--assistant'}`;

      const roleLabel = document.createElement('span');
      roleLabel.className = 'ai-role';
      roleLabel.textContent = role === 'user' ? 'Você' : 'Assistente MB Optical';
      bubble.appendChild(roleLabel);

      const textBox = document.createElement('div');
      textBox.className = 'ai-text';
      appendFormattedText(textBox, text);
      bubble.appendChild(textBox);

      if (role === 'assistant' && Array.isArray(screens) && screens.length > 0) {
        const screensBox = document.createElement('div');
        screensBox.className = 'ai-screens';
        screensBox.textContent = `Telas citadas: ${screens.join(' · ')}`;
        bubble.appendChild(screensBox);
      }

      aiLog.appendChild(bubble);
      if (aiBody) aiBody.scrollTop = aiBody.scrollHeight;
    }

    function setLoadingState(active) {
      loading = active;
      if (loadingEl) {
        loadingEl.remove();
        loadingEl = null;
      }
      if (active && aiLog) {
        if (aiEmpty) aiEmpty.hidden = true;
        loadingEl = document.createElement('div');
        loadingEl.className = 'ai-loading';
        loadingEl.textContent = 'Consultando a base de conhecimento do MB Optical...';
        aiLog.appendChild(loadingEl);
        if (aiBody) aiBody.scrollTop = aiBody.scrollHeight;
      }
      syncQuotaUI();
    }

    async function askQuestion(question) {
      const clean = question.trim();
      if (!clean || loading || remaining <= 0) return;
      if (!isHttp) {
        showAlert('Abra http://localhost:3000/apresentacao/ com o servidor Next.js rodando para testar a IA ao vivo.');
        return;
      }

      showAlert('');
      if (aiArrow) aiArrow.classList.add('is-dimmed');
      appendBubble('user', clean);
      if (aiInput) aiInput.value = '';
      setLoadingState(true);

      try {
        const res = await fetch('/api/public-usage-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: clean,
            history: history.slice(-4),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (typeof data.remaining === 'number') {
          remaining = Math.max(0, data.remaining);
        }
        if (!res.ok || typeof data.answer !== 'string') {
          throw new Error(typeof data.error === 'string' ? data.error : 'Não foi possível responder agora. Tente novamente.');
        }

        history.push({ role: 'user', content: clean }, { role: 'assistant', content: data.answer });
        setLoadingState(false);
        appendBubble('assistant', data.answer, data.screens);
      } catch (err) {
        setLoadingState(false);
        showAlert(err instanceof Error ? err.message : 'Não consegui conectar com a IA agora.');
      }
    }

    if (isHttp) {
      fetch('/api/public-usage-assistant')
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          if (data && typeof data.remaining === 'number') {
            remaining = Math.max(0, data.remaining);
            syncQuotaUI();
          }
        })
        .catch(() => {});
    } else {
      showAlert('Para testar a IA ao vivo, abra http://localhost:3000/apresentacao/ com o npm run dev ativo.');
    }

    aiSuggestions.forEach(btn => {
      btn.addEventListener('click', () => {
        const q = btn.getAttribute('data-ai-suggest') || '';
        void askQuestion(q);
      });
    });

    if (aiInput) {
      aiInput.addEventListener('input', syncQuotaUI);
      aiInput.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
          event.preventDefault();
          void askQuestion(aiInput.value);
        }
      });
    }

    if (aiForm && aiInput) {
      aiForm.addEventListener('submit', event => {
        event.preventDefault();
        void askQuestion(aiInput.value);
      });
    }

    if (aiReset) {
      aiReset.addEventListener('click', () => {
        if (loading) return;
        history = [];
        if (aiLog) aiLog.textContent = '';
        if (aiEmpty) aiEmpty.hidden = false;
        if (aiArrow) aiArrow.classList.remove('is-dimmed');
        showAlert('');
        syncQuotaUI();
      });
    }

    updateAiArrow();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(updateAiArrow);
    }
    addEventListener('load', updateAiArrow);
    let aiArrowResizeTimer = null;
    addEventListener('resize', () => {
      clearTimeout(aiArrowResizeTimer);
      aiArrowResizeTimer = setTimeout(updateAiArrow, 120);
    }, { passive: true });
    if (aiArrow && 'IntersectionObserver' in window) {
      const aiArrowObserver = new IntersectionObserver(entries => {
        if (entries[0] && entries[0].isIntersecting) {
          updateAiArrow();
          aiArrow.classList.add('is-visible');
          aiArrowObserver.disconnect();
        }
      }, { threshold: 0.25 });
      aiArrowObserver.observe(aiSection);
    } else if (aiArrow) {
      aiArrow.classList.add('is-visible');
    }

    syncQuotaUI();
  }

  const contactShortcut = document.getElementById('contact-shortcut');
  const contactPopover = document.getElementById('contact-popover');
  const contactTrigger = document.querySelector('[data-contact-trigger]');
  const contactFinale = document.getElementById('contato');

  if (contactShortcut && contactPopover && contactTrigger) {
    let contactOpen = false;
    let finaleVisible = false;

    const syncContactShortcut = () => {
      contactPopover.hidden = !contactOpen;
      contactTrigger.setAttribute('aria-expanded', String(contactOpen));
      contactShortcut.classList.toggle('is-hidden', finaleVisible && !contactOpen);
    };

    contactTrigger.addEventListener('click', () => {
      contactOpen = !contactOpen;
      syncContactShortcut();
    });

    contactPopover.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        contactOpen = false;
        syncContactShortcut();
      });
    });

    document.addEventListener('pointerdown', event => {
      if (!contactOpen) return;
      if (event.target instanceof Node && !contactShortcut.contains(event.target)) {
        contactOpen = false;
        syncContactShortcut();
      }
    });

    document.addEventListener('keydown', event => {
      if (contactOpen && event.key === 'Escape') {
        contactOpen = false;
        syncContactShortcut();
        contactTrigger.focus();
      }
    });

    if (contactFinale && 'IntersectionObserver' in window) {
      const contactObserver = new IntersectionObserver(entries => {
        const entry = entries[0];
        if (!entry) return;
        finaleVisible = entry.intersectionRatio >= 0.35;
        if (finaleVisible && contactOpen) {
          contactOpen = false;
        }
        syncContactShortcut();
      }, { threshold: [0, 0.35] });
      contactObserver.observe(contactFinale);
    }

    syncContactShortcut();
  }

  function requestRender() { if (!scheduled) { scheduled = true; requestAnimationFrame(render); } }
  addEventListener('scroll', requestRender, { passive: true });
  addEventListener('resize', requestRender, { passive: true });
  addEventListener('load', requestRender);
  requestRender();
})();
