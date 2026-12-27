"use client";

/**
 * Erro inesperado na entrada. O caso mais comum é a página ter ficado aberta
 * enquanto uma versão nova do escritório era publicada: o servidor não
 * reconhece mais o envio dela. Só recarregar resolve, por isso o botão não usa
 * o `retry` do Next, que montaria de novo a mesma página antiga.
 */
export default function ErroNaEntrada() {
  return (
    <main className="entrada">
      <div className="entrada-cartao">
        <p className="entrada-marca">Escritório Virtual</p>
        <div role="alert">
          <h1 className="entrada-titulo">Não deu para continuar</h1>
          <p className="entrada-apoio">Esta página pode ter ficado aberta durante uma atualização do escritório. Recarregue e tente de novo.</p>
        </div>
        <button type="button" className="botao-principal entrada-acao" onClick={() => window.location.reload()}>
          Recarregar
        </button>
      </div>
    </main>
  );
}
