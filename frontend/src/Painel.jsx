import { useEffect, useState } from 'react';
import { api } from './api';
import { dinheiro, data } from './formatos';

// plural(1, 'nota') → "1 nota";  plural(2, 'nota') → "2 notas"
function plural(quantidade, palavra) {
  return `${quantidade} ${palavra}${quantidade === 1 ? '' : 's'}`;
}

function Painel() {
  const [painel, setPainel] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    api('/api/painel')
      .then(setPainel)
      .catch((e) => setErro(e.message));
  }, []);

  if (erro) return <p className="erro">{erro}</p>;
  if (!painel) return <p>Carregando...</p>;

  return (
    <section>
      <div className="indicadores">
        <div className="cartao indicador">
          <span>A receber</span>
          <strong>{dinheiro(painel.total_a_receber_centavos)}</strong>
        </div>
        <div className="cartao indicador vencida">
          <span>Vencido ({plural(painel.qtd_vencidas, 'nota')})</span>
          <strong>{dinheiro(painel.total_vencido_centavos)}</strong>
        </div>
        <div className="cartao indicador a_vencer">
          <span>Vence em 7 dias ({plural(painel.qtd_a_vencer, 'nota')})</span>
          <strong>{dinheiro(painel.total_a_vencer_centavos)}</strong>
        </div>
        <div className="cartao indicador paga">
          <span>Recebido no mês</span>
          <strong>{dinheiro(painel.recebido_no_mes_centavos)}</strong>
        </div>
      </div>

      <div className="cartao">
        <h2>Próximos vencimentos</h2>
        {painel.proximos_vencimentos.length === 0 ? (
          <p>Nenhuma nota vence nos próximos 7 dias.</p>
        ) : (
          <div className="tabela">
            <table>
              <thead>
                <tr>
                  <th>Nota</th>
                  <th>Cliente</th>
                  <th>Vencimento</th>
                  <th>Saldo</th>
                </tr>
              </thead>
              <tbody>
                {painel.proximos_vencimentos.map((nota) => (
                  <tr key={nota.id}>
                    <td>{nota.numero}</td>
                    <td>{nota.cliente_nome}</td>
                    <td>
                      {data(nota.data_vencimento)}{' '}
                      ({nota.dias_para_vencer === 0 ? 'hoje' : `em ${plural(nota.dias_para_vencer, 'dia')}`})
                    </td>
                    <td>{dinheiro(nota.saldo_centavos)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

export default Painel;