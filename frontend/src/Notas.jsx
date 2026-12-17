import { Fragment, useEffect, useState } from 'react';
import { api } from './api';
import { dinheiro, data, hoje } from './formatos';

export const NOMES_STATUS = {
  em_aberto: 'Em aberto',
  a_vencer: 'A vencer',
  vencida: 'Vencida',
  paga: 'Paga',
  cancelada: 'Cancelada',
};

const STATUS_QUE_ACEITAM_PAGAMENTO = ['em_aberto', 'a_vencer', 'vencida'];

function FormNota({ onSalva, onFechar }) {
  const [form, setForm] = useState({
    numero: '',
    cliente_id: '',
    descricao: '',
    data_emissao: hoje(),
    data_vencimento: '',
    valor: '',
  });
  const [clientes, setClientes] = useState([]);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    api('/api/clientes')
      .then(setClientes)
      .catch((e) => setErro(e.message));
  }, []);

  function alterar(evento) {
    setForm({ ...form, [evento.target.name]: evento.target.value });
  }

  async function salvar(evento) {
    evento.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      const nota = await api('/api/notas', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      onSalva(nota);
    } catch (e) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="form-pagamento" onSubmit={salvar}>
      <p><strong>Nova nota</strong></p>
      <div className="campos">
        <label>
          Número
          <input name="numero" value={form.numero} onChange={alterar} required />
        </label>
        <label>
          Cliente
          <select name="cliente_id" value={form.cliente_id} onChange={alterar} required>
            <option value="">Selecione...</option>
            {clientes.map((cliente) => (
              <option key={cliente.id} value={cliente.id}>{cliente.nome}</option>
            ))}
          </select>
        </label>
        <label>
          Descrição
          <input name="descricao" value={form.descricao} onChange={alterar} />
        </label>
        <label>
          Emissão
          <input name="data_emissao" type="date" value={form.data_emissao} onChange={alterar} required />
        </label>
        <label>
          Vencimento
          <input name="data_vencimento" type="date" value={form.data_vencimento} onChange={alterar} required />
        </label>
        <label>
          Valor (R$)
          <input name="valor" value={form.valor} onChange={alterar} placeholder="1.234,56" required />
        </label>
      </div>
      {erro && <p className="erro">{erro}</p>}
      <div className="acoes">
        <button type="submit" disabled={enviando}>
          {enviando ? 'Salvando...' : 'Salvar nota'}
        </button>
        <button type="button" className="secundario" onClick={onFechar}>
          Fechar
        </button>
      </div>
    </form>
  );
}

function FormPagamento({ nota, onPago, onFechar }) {
  const [valor, setValor] = useState((nota.saldo_centavos / 100).toFixed(2).replace('.', ','));
  const [dataPagamento, setDataPagamento] = useState(hoje());
  const [forma, setForma] = useState('Pix');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function pagar(evento) {
    evento.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      await api(`/api/notas/${nota.id}/pagamentos`, {
        method: 'POST',
        body: JSON.stringify({ valor, data_pagamento: dataPagamento, forma_pagamento: forma }),
      });
      onPago();
    } catch (e) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="form-pagamento" onSubmit={pagar}>
      <p>
        <strong>Pagamento da {nota.numero}</strong> (saldo: {dinheiro(nota.saldo_centavos)})
      </p>
      <div className="campos">
        <label>
          Valor (R$)
          <input value={valor} onChange={(e) => setValor(e.target.value)} required />
        </label>
        <label>
          Data
          <input type="date" value={dataPagamento} onChange={(e) => setDataPagamento(e.target.value)} required />
        </label>
        <label>
          Forma
          <select value={forma} onChange={(e) => setForma(e.target.value)}>
            <option>Pix</option>
            <option>Boleto</option>
            <option>Transferência</option>
            <option>Cartão</option>
            <option>Dinheiro</option>
          </select>
        </label>
      </div>
      {erro && <p className="erro">{erro}</p>}
      <div className="acoes">
        <button type="submit" disabled={enviando}>
          {enviando ? 'Salvando...' : 'Confirmar pagamento'}
        </button>
        <button type="button" className="secundario" onClick={onFechar}>
          Fechar
        </button>
      </div>
    </form>
  );
}

function Notas({ usuario }) {
  const [notas, setNotas] = useState([]);
  const [filtro, setFiltro] = useState('');
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [cadastrando, setCadastrando] = useState(false);
  const [pagando, setPagando] = useState(null);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    setCarregando(true);
    setErro('');
    const endereco = filtro ? `/api/notas?status=${filtro}` : '/api/notas';
    api(endereco)
      .then(setNotas)
      .catch((e) => setErro(e.message))
      .finally(() => setCarregando(false));
  }, [filtro, versao]);

  function recarregar() {
    setVersao((v) => v + 1);
  }

  function aoCadastrar(nota) {
    setCadastrando(false);
    setMensagem(`Nota ${nota.numero} cadastrada.`);
    recarregar();
  }

  function aoPagar(nota) {
    setPagando(null);
    setMensagem(`Pagamento registrado na nota ${nota.numero}.`);
    recarregar();
  }

  async function cancelar(nota) {
    if (!window.confirm(`Cancelar a nota ${nota.numero}? Esta ação não pode ser desfeita.`)) return;
    setMensagem('');
    try {
      await api(`/api/notas/${nota.id}/cancelar`, { method: 'PATCH' });
      setMensagem(`Nota ${nota.numero} cancelada.`);
      recarregar();
    } catch (e) {
      setErro(e.message);
    }
  }

  return (
    <section className="cartao">
      <div className="cabecalho-secao">
        <h2>Notas</h2>
        <div className="acoes">
          <label className="filtro">
            Status
            <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              <option value="">Todos</option>
              {Object.entries(NOMES_STATUS).map(([valor, nome]) => (
                <option key={valor} value={valor}>{nome}</option>
              ))}
            </select>
          </label>
          {!cadastrando && (
            <button onClick={() => { setMensagem(''); setCadastrando(true); }}>Nova nota</button>
          )}
        </div>
      </div>

      {cadastrando && <FormNota onSalva={aoCadastrar} onFechar={() => setCadastrando(false)} />}

      {mensagem && <p className="sucesso">{mensagem}</p>}
      {erro && <p className="erro">{erro}</p>}
      {carregando && <p>Carregando...</p>}
      {!carregando && !erro && notas.length === 0 && <p>Nenhuma nota encontrada.</p>}

      {!carregando && notas.length > 0 && (
        <div className="tabela">
          <table>
            <thead>
              <tr>
                <th>Nota</th>
                <th>Cliente</th>
                <th>Vencimento</th>
                <th>Valor</th>
                <th>Saldo</th>
                <th>Status</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {notas.map((nota) => (
                <Fragment key={nota.id}>
                  <tr>
                    <td>{nota.numero}</td>
                    <td>{nota.cliente_nome}</td>
                    <td>{data(nota.data_vencimento)}</td>
                    <td>{dinheiro(nota.valor_centavos)}</td>
                    <td>{dinheiro(nota.saldo_centavos)}</td>
                    <td><span className={`selo ${nota.status}`}>{NOMES_STATUS[nota.status]}</span></td>
                    <td className="acoes">
                      {STATUS_QUE_ACEITAM_PAGAMENTO.includes(nota.status) && (
                        <button onClick={() => { setMensagem(''); setPagando(nota.id); }}>Pagar</button>
                      )}
                      {usuario.perfil === 'admin' && STATUS_QUE_ACEITAM_PAGAMENTO.includes(nota.status) && (
                        <button className="perigo" onClick={() => cancelar(nota)}>Cancelar</button>
                      )}
                    </td>
                  </tr>
                  {pagando === nota.id && (
                    <tr>
                      <td colSpan={7}>
                        <FormPagamento nota={nota} onPago={() => aoPagar(nota)} onFechar={() => setPagando(null)} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default Notas;