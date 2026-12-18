// Importa a biblioteca Express
const express = require('express');

const db = require('./db');

const crypto = require('node:crypto');

const { conferirSenha } = require('./seguranca');

const { documentoValido, emailValido, somenteDigitos, dataValida, paraCentavos } = require('./validacoes');

// Cria uma instância do aplicativo Express
const app = express();

// Permite que a API aceite requisições com corpo em formato JSON
app.use(express.json());

// ---------- Autenticação ----------

// Rotas que funcionam sem login
const rotasPublicas = ['/api/login', '/api/saude'];

function autenticar(req, res, next) {
  if (rotasPublicas.includes(req.path)) return next();

  const cabecalho = req.headers.authorization || '';
  const token = cabecalho.startsWith('Bearer ') ? cabecalho.slice(7) : '';

  const usuario = db.prepare(`
    SELECT u.id, u.nome, u.email, u.perfil
    FROM sessoes s
    JOIN usuarios u ON u.id = s.usuario_id
    WHERE s.token = ? AND s.expira_em > datetime('now')
  `).get(token);

  if (!usuario) return res.status(401).json({ erro: 'Faça login para continuar.' });

  req.usuario = usuario;
  req.token = token;
  next();
}

app.use(autenticar);

// Quem está logado?
app.get('/api/eu', (req, res) => res.json(req.usuario));

// Só deixa passar quem tem perfil admin
function exigirAdmin(req, res, next) {
  if (req.usuario.perfil !== 'admin') {
    return res.status(403).json({ erro: 'Apenas administradores podem fazer isso.' });
  }
  next();
}

// Valida e limpa os dados de um cliente.
// Devolve { erro } se algo estiver errado, ou { dados } com os dados prontos para gravar.
function validarCliente(body) {
  const nome = String(body.nome || '').trim();
  const documento = somenteDigitos(body.documento);
  const email = String(body.email || '').trim().toLowerCase();
  const telefone = String(body.telefone || '').trim();

  if (!nome) return { erro: 'O nome é obrigatório.' };
  if (!documentoValido(documento)) return { erro: 'CPF ou CNPJ inválido.' };
  if (!emailValido(email)) return { erro: 'E-mail inválido.' };
  if (!telefone) return { erro: 'O telefone é obrigatório.' };

  return { dados: { nome, documento, email, telefone } };
}

// Rotas da API
// Define uma rota GET para a raiz da API
app.get('/api/saude', (req, res) => {
  res.json({ ok: true, mensagem: 'Servidor funcionando' });
});

app.get('/api/hora', (req, res) => {
  const agora = new Date();
  const hora = agora.toLocaleTimeString('pt-BR');
  const data = agora.toLocaleDateString('pt-BR');
  res.json({ hora: hora, data: data });
});

app.get('/api/clientes', (req, res) => {
  const clientes = db.prepare('SELECT * FROM clientes ORDER BY nome').all();
  res.json(clientes);
});

// Nova rota: busca um cliente pelo id
app.get('/api/clientes/:id', (req, res) => {
  const cliente = db.prepare('SELECT * FROM clientes WHERE id = ?').get(req.params.id)

  if(!cliente) {
    return res.status(404).json({erro: 'Cliente não encontrado'});
  }

  res.json(cliente);
  
});

// Cadastra um novo cliente
app.post('/api/clientes', (req, res) => {
  const { erro, dados } = validarCliente(req.body || {});
  if (erro) {
    return res.status(400).json({ erro });
  }

  try {
    const resultado = db
      .prepare('INSERT INTO clientes (nome, documento, email, telefone) VALUES (?, ?, ?, ?)')
      .run(dados.nome, dados.documento, dados.email, dados.telefone);

    const novo = db.prepare('SELECT * FROM clientes WHERE id = ?').get(resultado.lastInsertRowid);
    res.status(201).json(novo);
  } catch (e) {
    if (e.message.includes('UNIQUE')) {
      return res.status(409).json({ erro: 'Já existe um cliente com este documento ou e-mail.' });
    }
    throw e;
  }
});

// Edita um cliente existente
app.put('/api/clientes/:id', (req, res) => {
  const { erro, dados } = validarCliente(req.body || {});
  if (erro) {
    return res.status(400).json({ erro });
  }

  try {
    const resultado = db
      .prepare('UPDATE clientes SET nome = ?, documento = ?, email = ?, telefone = ? WHERE id = ?')
      .run(dados.nome, dados.documento, dados.email, dados.telefone, req.params.id);

    if (resultado.changes === 0) {
      return res.status(404).json({ erro: 'Cliente não encontrado.' });
    }

    const atualizado = db.prepare('SELECT * FROM clientes WHERE id = ?').get(req.params.id);
    res.json(atualizado);
  } catch (e) {
    if (e.message.includes('UNIQUE')) {
      return res.status(409).json({ erro: 'Já existe outro cliente com este documento ou e-mail.' });
    }
    throw e;
  }
});

app.delete('/api/clientes/:id', exigirAdmin, (req, res) => {
  const { total } = db.prepare('SELECT COUNT(*) AS total FROM notas WHERE cliente_id = ?').get(req.params.id);
  if (total > 0) {
    return res.status(409).json({ erro: `Não é possível excluir: este cliente tem ${total} nota(s) cadastrada(s).` });
  }

  const resultado = db.prepare('DELETE FROM clientes WHERE id = ?').run(req.params.id);
  if (resultado.changes === 0) {
    return res.status(404).json({ erro: 'Cliente não encontrado.' });
  }
  res.status(204).end();
});

// ---------- Notas ----------

// Valida e limpa os dados de uma nota
function validarNota(body) {
  const numero = String(body.numero || '').trim();
  const clienteId = Number(body.cliente_id);
  const descricao = String(body.descricao || '').trim() || null;
  const dataEmissao = body.data_emissao;
  const dataVencimento = body.data_vencimento;
  const valorCentavos = paraCentavos(body.valor);

  if (!numero) return { erro: 'O número da nota é obrigatório.' };
  if (!db.prepare('SELECT id FROM clientes WHERE id = ?').get(clienteId)) {
    return { erro: 'Cliente não encontrado.' };
  }
  if (!dataValida(dataEmissao)) return { erro: 'Data de emissão inválida (use AAAA-MM-DD).' };
  if (!dataValida(dataVencimento)) return { erro: 'Data de vencimento inválida (use AAAA-MM-DD).' };
  if (dataVencimento < dataEmissao) return { erro: 'O vencimento não pode ser antes da emissão.' };
  if (!(valorCentavos > 0)) return { erro: 'O valor deve ser maior que zero.' };

  return { dados: { numero, clienteId, descricao, dataEmissao, dataVencimento, valorCentavos } };
}

// Cadastra uma nova nota
app.post('/api/notas', (req, res) => {
  const { erro, dados } = validarNota(req.body || {});
  if (erro) {
    return res.status(400).json({ erro });
  }

  try {
    const resultado = db
      .prepare(`INSERT INTO notas (numero, cliente_id, descricao, data_emissao, data_vencimento, valor_centavos)
                VALUES (?, ?, ?, ?, ?, ?)`)
      .run(dados.numero, dados.clienteId, dados.descricao, dados.dataEmissao, dados.dataVencimento, dados.valorCentavos);

    const nova = db.prepare('SELECT * FROM notas WHERE id = ?').get(resultado.lastInsertRowid);
    res.status(201).json(nova);
  } catch (e) {
    if (e.message.includes('UNIQUE')) {
      return res.status(409).json({ erro: 'Já existe uma nota com este número.' });
    }
    throw e;
  }
});

// Consulta base das notas, com pagamentos, saldo e status calculado.
// Usada pela listagem e pelo painel, para a regra ficar num lugar só.
const SQL_NOTAS = `
  SELECT n.*, c.nome AS cliente_nome,
    COALESCE(p.pago, 0) AS valor_pago_centavos,
    n.valor_centavos - COALESCE(p.pago, 0) AS saldo_centavos,
    CAST(julianday(n.data_vencimento) - julianday(date('now', 'localtime')) AS INTEGER) AS dias_para_vencer,
    CASE
      WHEN n.cancelada = 1 THEN 'cancelada'
      WHEN COALESCE(p.pago, 0) >= n.valor_centavos THEN 'paga'
      WHEN n.data_vencimento < date('now', 'localtime') THEN 'vencida'
      WHEN n.data_vencimento <= date('now', 'localtime', '+7 days') THEN 'a_vencer'
      ELSE 'em_aberto'
    END AS status
  FROM notas n
  JOIN clientes c ON c.id = n.cliente_id
  LEFT JOIN (
    SELECT nota_id, SUM(valor_centavos) AS pago
    FROM pagamentos
    GROUP BY nota_id
  ) p ON p.nota_id = n.id
`;

app.get('/api/notas', (req, res) => {
  const filtros = [];
  const valores = [];

  if (req.query.status) {
    filtros.push('status = ?');
    valores.push(req.query.status);
  }
  if (req.query.cliente_id) {
    filtros.push('cliente_id = ?');
    valores.push(Number(req.query.cliente_id));
  }

  const where = filtros.length > 0 ? `WHERE ${filtros.join(' AND ')}` : '';

  const notas = db.prepare(`
    SELECT * FROM (${SQL_NOTAS})
    ${where}
    ORDER BY data_vencimento
  `).all(...valores);

  res.json(notas);
});

// ---------- Painel ----------

app.get('/api/painel', (req, res) => {
  const resumo = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN status IN ('em_aberto', 'a_vencer', 'vencida') THEN saldo_centavos END), 0) AS total_a_receber_centavos,
      COUNT(CASE WHEN status = 'vencida' THEN 1 END) AS qtd_vencidas,
      COALESCE(SUM(CASE WHEN status = 'vencida' THEN saldo_centavos END), 0) AS total_vencido_centavos,
      COUNT(CASE WHEN status = 'a_vencer' THEN 1 END) AS qtd_a_vencer,
      COALESCE(SUM(CASE WHEN status = 'a_vencer' THEN saldo_centavos END), 0) AS total_a_vencer_centavos
    FROM (${SQL_NOTAS})
  `).get();

  const { recebido } = db.prepare(`
    SELECT COALESCE(SUM(valor_centavos), 0) AS recebido
    FROM pagamentos
    WHERE strftime('%Y-%m', data_pagamento) = strftime('%Y-%m', 'now', 'localtime')
  `).get();

  const proximosVencimentos = db.prepare(`
    SELECT id, numero, cliente_nome, data_vencimento, saldo_centavos, dias_para_vencer
    FROM (${SQL_NOTAS})
    WHERE status = 'a_vencer'
    ORDER BY data_vencimento
  `).all();

  res.json({
    ...resumo,
    recebido_no_mes_centavos: recebido,
    proximos_vencimentos: proximosVencimentos,
  });
});

// ---------- Relatórios ----------

app.get('/api/relatorios/clientes', (req, res) => {
  const relatorio = db.prepare(`
    SELECT cliente_id, cliente_nome,
      COUNT(*) AS qtd_notas,
      COALESCE(SUM(CASE WHEN status IN ('em_aberto', 'a_vencer', 'vencida') THEN saldo_centavos END), 0) AS total_a_receber_centavos,
      COALESCE(SUM(CASE WHEN status = 'vencida' THEN saldo_centavos END), 0) AS total_vencido_centavos,
      MAX(CASE WHEN status = 'vencida' THEN -dias_para_vencer END) AS maior_atraso_dias
    FROM (${SQL_NOTAS})
    GROUP BY cliente_id, cliente_nome
    ORDER BY total_vencido_centavos DESC, total_a_receber_centavos DESC
  `).all();

  res.json(relatorio);
});

app.patch('/api/notas/:id/cancelar', exigirAdmin, (req, res) => {
  const resultado = db.prepare('UPDATE notas SET cancelada = 1 WHERE id = ?').run(req.params.id);
  if (resultado.changes === 0) {
    return res.status(404).json({ erro: 'Nota não encontrada.' });
  }
  res.json(db.prepare('SELECT * FROM notas WHERE id = ?').get(req.params.id));
});

// ---------- Pagamentos ----------

app.post('/api/notas/:id/pagamentos', (req, res) => {
  const nota = db.prepare('SELECT * FROM notas WHERE id = ?').get(req.params.id);
  if (!nota) return res.status(404).json({ erro: 'Nota não encontrada.' });
  if (nota.cancelada === 1) return res.status(400).json({ erro: 'Não é possível pagar uma nota cancelada.' });

  const dataPagamento = req.body.data_pagamento;
  const valorCentavos = paraCentavos(req.body.valor);
  const formaPagamento = String(req.body.forma_pagamento || '').trim() || null;

  if (!dataValida(dataPagamento)) return res.status(400).json({ erro: 'Data de pagamento inválida (use AAAA-MM-DD).' });
  if (!(valorCentavos > 0)) return res.status(400).json({ erro: 'O valor deve ser maior que zero.' });

  const { pago } = db.prepare(
    'SELECT COALESCE(SUM(valor_centavos), 0) AS pago FROM pagamentos WHERE nota_id = ?'
  ).get(nota.id);
  const saldo = nota.valor_centavos - pago;

  if (saldo === 0) return res.status(400).json({ erro: 'Esta nota já está totalmente paga.' });
  if (valorCentavos > saldo) {
    const saldoTexto = (saldo / 100).toFixed(2).replace('.', ',');
    return res.status(400).json({ erro: `O valor ultrapassa o saldo da nota (R$ ${saldoTexto}).` });
  }

  const resultado = db.prepare(`
    INSERT INTO pagamentos (nota_id, data_pagamento, valor_centavos, forma_pagamento)
    VALUES (?, ?, ?, ?)
  `).run(nota.id, dataPagamento, valorCentavos, formaPagamento);

  res.status(201).json(db.prepare('SELECT * FROM pagamentos WHERE id = ?').get(resultado.lastInsertRowid));
});

// ---------- Login ----------

app.post('/api/login', (req, res) => {                                      
  const email = String(req.body.email || '').trim().toLowerCase();
  const senha = String(req.body.senha || '');

  const usuario = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
  if (!usuario || !conferirSenha(senha, usuario.senha_hash)) {
    return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
  }

  const token = crypto.randomBytes(32).toString('hex');
  db.prepare(`
    INSERT INTO sessoes (token, usuario_id, expira_em)
    VALUES (?, ?, datetime('now', '+8 hours'))
  `).run(token, usuario.id);

  res.json({
    token,
    usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, perfil: usuario.perfil },
  });
});

app.post('/api/logout', (req, res) => {
  db.prepare('DELETE FROM sessoes WHERE token = ?').run(req.token);
  res.status(204).end();
});

// Inicia o servidor na porta 3001
// app.listen(3001, () => {
    //console.log('Servidor rodando na porta 3001');

// Só liga o servidor quando este arquivo é executado diretamente (npm run dev).
// Quando é importado pelos testes, apenas entrega o app.
if (require.main === module) {
  app.listen(3001, () => console.log('Servidor rodando na porta 3001'));
};

module.exports = app;