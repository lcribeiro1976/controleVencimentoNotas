// Faz uma requisição ao back-end já com o token (se houver)
// e transforma as respostas de erro em exceções com a mensagem do servidor.
export async function api(caminho, opcoes = {}) {
  const token = localStorage.getItem('token');

  const resposta = await fetch(caminho, {
    ...opcoes,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...opcoes.headers,
    },
  });

  if (resposta.status === 204) return null;

  const dados = await resposta.json().catch(() => null);

  if (!resposta.ok) {
    throw new Error(dados?.erro || 'Erro ao falar com o servidor.');
  }

  return dados;
}