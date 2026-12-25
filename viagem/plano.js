/*
 * Cadastro e PDF do plano de viagem.
 * Só nome, e-mail, WhatsApp e consentimento são enviados. Os números do
 * simulador são lidos da tela e viram PDF no próprio navegador.
 */
(function () {
  var ENDPOINT = 'https://southamerica-east1-trilogia-dashboard.cloudfunctions.net/capturarLeadViagem';
  function $(id) { return document.getElementById(id); }
  function txt(id) { return $(id).textContent.replace(/\s+/g, ' ').trim(); }
  function val(id) { return $(id).value.trim(); }

  var dlg = $('plano-dlg'), form = $('plano-form'), pronto = $('plano-pronto');
  var erro = $('plano-erro'), enviar = $('plano-enviar');
  var liberado = false, libPromise = null;

  function carregarLib() {
    if (window.jspdf) return Promise.resolve();
    if (!libPromise) libPromise = new Promise(function (ok, falha) {
      var s = document.createElement('script');
      s.src = '/viagem/jspdf.umd.min.js';
      s.onload = ok;
      s.onerror = function () { libPromise = null; s.remove(); falha(new Error('lib')); };
      document.head.appendChild(s);
    });
    return libPromise;
  }

  function montarPdf() {
    var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    var y = 22, M = 18, L = 174;
    function quebra(alt) { if (y + alt > 280) { doc.addPage(); y = 22; } }
    function titulo(t) {
      quebra(18); y += 5;
      doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(122, 92, 58).text(t, M, y);
      doc.setDrawColor(184, 137, 42).line(M, y + 2, M + L, y + 2);
      y += 9;
    }
    function par(a, b) {
      doc.setFont('helvetica', 'normal').setFontSize(11).setTextColor(44, 30, 18);
      var linhas = doc.splitTextToSize(a, b ? L - 45 : L);
      quebra(linhas.length * 6);
      doc.text(linhas, M, y);
      if (b) doc.text(b, M + L, y, { align: 'right' });
      y += linhas.length * 6;
    }

    var destino = val('f-destino');
    doc.setFont('helvetica', 'bold').setFontSize(22).setTextColor(44, 30, 18).text('Meu plano de viagem', M, y);
    y += 8;
    par([destino, val('f-pessoas') && 'Pessoas: ' + val('f-pessoas'), val('f-dias') && 'Dias: ' + val('f-dias')].filter(Boolean).join('  |  ') || 'Sem destino informado');
    par('Gerado em ' + new Date().toLocaleDateString('pt-BR'));

    titulo('Resumo');
    par('Total previsto', txt('s-total'));
    par('Teto definido', txt('s-teto'));
    par(txt('s-saldo-l'), txt('s-saldo'));
    par('Situação', txt('s-chip'));

    titulo('Onde o dinheiro vai');
    Array.prototype.forEach.call(document.querySelectorAll('#s-brk .br .h'), function (h) {
      par(h.querySelector('span').textContent, h.querySelector('b').textContent);
    });

    titulo('Carro ou avião');
    par('Carro', txt('v-carro'));
    par('Avião', txt('v-aviao'));
    par('Na conta deste plano: ' + ($('meio-aviao').checked ? 'avião' : 'carro'));

    var passeios = document.querySelectorAll('#pass .row');
    if (passeios.length) {
      titulo('Passeios');
      Array.prototype.forEach.call(passeios, function (r, i) {
        var nome = r.querySelector('[data-k=nome]').value.trim() || 'Passeio ' + (i + 1);
        var v = parseFloat(r.querySelector('[data-k=valor]').value) || 0;
        var entra = r.querySelector('[data-k=entra]').checked;
        par(nome + (entra ? '' : ' (fica de fora)'), v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
      });
    }

    titulo('Parcelas');
    Array.prototype.forEach.call($('pay').children, function (el) { par(el.textContent.replace(/\s+/g, ' ').trim()); });

    y += 6;
    doc.setFontSize(9);
    par('Material educativo. Não recomenda produto financeiro. Parcelas simuladas sem juros.');
    doc.save('meu-plano-de-viagem.pdf');
  }

  function baixarPlano() {
    erro.textContent = '';
    carregarLib().then(montarPdf).catch(function () {
      erro.textContent = 'Não foi possível montar o PDF. Verifique a conexão e tente de novo.';
    });
  }

  function mostrarPronto() {
    form.hidden = true;
    pronto.hidden = false;
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-plano]'), function (b) {
    b.addEventListener('click', function () {
      erro.textContent = '';
      if (liberado) mostrarPronto();
      dlg.showModal();
      carregarLib().catch(function () {});
    });
  });
  $('plano-fechar').addEventListener('click', function () { dlg.close(); });
  $('plano-baixar').addEventListener('click', baixarPlano);

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    erro.textContent = '';
    enviar.disabled = true;
    enviar.textContent = 'Enviando...';
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: {
        nome: val('plano-nome'),
        email: val('plano-email'),
        whatsapp: val('plano-whatsapp'),
        site: val('plano-site'),
        consentimento: $('plano-ok').checked
      } })
    }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok || j.error) {
          var msg = j.error && j.error.status !== 'INTERNAL' && j.error.message;
          throw new Error(msg || 'Não foi possível registrar seus dados agora. Tente de novo em alguns minutos.');
        }
      });
    }).then(function () {
      liberado = true;
      // Só o evento de funil, sem nenhum dado. O Pixel só existe para quem aceitou os cookies.
      if (window.fbq) window.fbq('track', 'Lead');
      mostrarPronto();
    }).catch(function (err) {
      erro.textContent = err instanceof TypeError || err instanceof SyntaxError
        ? 'Não foi possível enviar. Verifique a conexão e tente de novo.' : err.message;
    }).then(function () {
      enviar.disabled = false;
      enviar.textContent = 'Liberar meu PDF';
    });
  });
})();
