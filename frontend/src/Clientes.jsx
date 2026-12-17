import { useEffect, useState } from 'react';
import { api } from './api';
import { documento } from './formatos';

const FORM_VAZIO = { nome: '', documento: '', email: '', telefone: '' };

function FormCliente({ onSalvo, onFechar }) {
  const [form, setForm] = useState(FORM_VAZIO);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  function alterar(evento) {
    setForm({ ...form, [evento.target.name]: evento.target.value });
  }

  async function salvar(evento) {
    evento.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      const cliente = await api('/api/clientes', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      onSalvo(cliente);
    } catch (e) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="form-pagamento" onSubmit={salvar}>
      <p><strong>Novo cliente</strong></p>
      <div className="campos">
        <label>
          Nome
          <input name="nome" value={form.nome} onChange={alterar} required />
        </label>
        <label>
          CPF ou CNPJ
          <input name="documento" value={form.documento} onChange={alterar} required />
        </label>
        <label>
          E-mail
          <input name="email" type="email" value={form.email} onChange={alterar} required />
        </label>
        <label>
          Telefone
          <input name="telefone" value={form.telefone} onChange={alterar} required />
        </label>
      </div>
      {erro && <p className="erro">{erro}</p>}
      <div className="acoes">
        <button type="submit" disabled={enviando}>
          {enviando ? 'Salvando...' : 'Salvar cliente'}
        </button>
        <button type="button" className="secundario" onClick={onFechar}>
          Fechar
        </button>
      </div>
    </form>
  );
}

function Clientes({ usuario }) {
  const [clientes, setClientes] = useState([]);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [cadastrando, setCadastrando] = useState(false);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    setCarregando(true);
    api('/api/clientes')
      .then(setClientes)
      .catch((e) => setErro(e.message))
      .finally(() => setCarregando(false));
  }, [versao]);

  function aoSalvar(cliente) {
    setCadastrando(false);
    setMensagem(`Cliente ${cliente.nome} cadastrado.`);
    setVersao((v) => v + 1);
  }

  async function excluir(cliente) {
    if (!window.confirm(`Excluir o cliente ${cliente.nome}?`)) return;
    setMensagem('');
    setErro('');
    try {
      await api(`/api/clientes/${cliente.id}`, { method: 'DELETE' });
      setMensagem(`Cliente ${cliente.nome} excluído.`);
      setVersao((v) => v + 1);
    } catch (e) {
      setErro(e.message);
    }
  }

  return (
    <section className="cartao">
      <div className="cabecalho-secao">
        <h2>Clientes</h2>
        {!cadastrando && (
          <button onClick={() => { setMensagem(''); setErro(''); setCadastrando(true); }}>
            Novo cliente
          </button>
        )}
      </div>

      {cadastrando && <FormCliente onSalvo={aoSalvar} onFechar={() => setCadastrando(false)} />}

      {mensagem && <p className="sucesso">{mensagem}</p>}
      {erro && <p className="erro">{erro}</p>}
      {carregando && <p>Carregando...</p>}

      {!carregando && clientes.length > 0 && (
        <div className="tabela">
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>CPF/CNPJ</th>
                <th>E-mail</th>
                <th>Telefone</th>
                {usuario.perfil === 'admin' && <th>Ações</th>}
              </tr>
            </thead>
            <tbody>
              {clientes.map((cliente) => (
                <tr key={cliente.id}>
                  <td>{cliente.nome}</td>
                  <td>{documento(cliente.documento)}</td>
                  <td>{cliente.email}</td>
                  <td>{cliente.telefone}</td>
                  {usuario.perfil === 'admin' && (
                    <td className="acoes">
                      <button className="perigo" onClick={() => excluir(cliente)}>Excluir</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default Clientes;