// Endereço do Aniel + verificação de login, compartilhados por TODOS os scripts.
// O Aniel já alternou mais de uma vez entre estes dois endereços (o que sai do
// ar responde 404), então o robô testa um por um e usa o que estiver no ar.
// Se surgir um endereço novo, é só acrescentar na lista.
// Também dá pra fixar um sem editar arquivo: variável de ambiente ANIEL_URL.

const ANIEL_URLS = process.env.ANIEL_URL ? [process.env.ANIEL_URL] : [
  'https://proxxima.sinapseinformatica.com.br/Web/Aniel.Connect/#!',
  'https://proxxima.sinapseinformatica.com.br/Proxxima/Web/Aniel.Connect/#!',
];

// Abre o primeiro endereço do Aniel que responder sem erro (404, 500, fora do ar).
async function abrirAniel(page) {
  const falhas = [];
  for (const url of ANIEL_URLS) {
    try {
      const resp = await page.goto(url, { waitUntil: 'domcontentloaded' });
      if (!resp || resp.ok()) return url;
      falhas.push(`${url} -> HTTP ${resp.status()}`);
    } catch (e) {
      falhas.push(`${url} -> ${e.message.split('\n')[0]}`);
    }
  }
  throw new Error(`Nenhum endereço do Aniel respondeu: ${falhas.join(' | ')}. O endereço pode ter mudado de novo (ver ANIEL_URLS em aniel-common.js).`);
}

const MENU_SELECTOR = 'a.nav-link:has-text("Gestão de Técnicos")';

// Espera a tela principal do Aniel (menu "Gestão de Técnicos") OU detecta que
// caiu na tela de login. Antes, o script só esperava o menu e, se o Aniel
// mostrasse a tela de login (sessão perdida / endereço novo), ficava parado até
// o timeout (90-150s) com um erro genérico. Agora falha em poucos segundos com
// uma mensagem clara e guarda print/HTML da tela em debug\.
//
// dump: função opcional (nome) => Promise, pra salvar print/HTML da tela.
async function esperarMenuOuLogin(page, { timeoutMs = 60000, dump } = {}) {
  const menu = page.locator(MENU_SELECTOR).first();
  const campoSenha = page.locator('input[type="password"]:visible').first();
  const inicio = Date.now();
  let loginDesde = null;

  while (Date.now() - inicio < timeoutMs) {
    if (page.isClosed()) throw new Error('O navegador fechou enquanto esperava o Aniel carregar.');
    if (await menu.isVisible().catch(() => false)) return;

    const url = page.url();
    const naTelaDeLogin =
      /\/Login|\/Account\/|ReturnUrl/i.test(url) ||
      (await campoSenha.isVisible().catch(() => false));

    if (naTelaDeLogin) {
      // só considera login "de verdade" se ficar assim por 4s (evita falso
      // positivo durante redirecionamentos rápidos do próprio Aniel)
      if (!loginDesde) loginDesde = Date.now();
      if (Date.now() - loginDesde > 4000) {
        if (dump) await dump('aniel-sessao-expirada').catch(() => {});
        throw new Error(
          `Aniel pediu login (sessão salva não vale neste endereço: ${url}). ` +
          'Rode ATUALIZAR-LOGIN-ANIEL.bat (ou "node login-setup.js" e "node login-setup-produtividade.js") para logar de novo.'
        );
      }
    } else {
      loginDesde = null;
    }
    await page.waitForTimeout(1000);
  }

  if (dump) await dump('aniel-menu-nao-apareceu').catch(() => {});
  let titulo = '';
  try { titulo = await page.title(); } catch (e) {}
  throw new Error(
    `O menu "Gestão de Técnicos" não apareceu em ${Math.round(timeoutMs / 1000)}s ` +
    `(URL atual: ${page.url()} | título: "${titulo}"). Veja o print em debug\\aniel-menu-nao-apareceu.png.`
  );
}

module.exports = { ANIEL_URLS, abrirAniel, MENU_SELECTOR, esperarMenuOuLogin };
