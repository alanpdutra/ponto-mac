# Ponto Inteligente

App de barra de menus para macOS que lembra a hora de bater o ponto. Ele não registra ponto: só avisa na hora certa e abre o sistema de ponto da sua empresa com um clique.

Nasceu de um problema bem concreto: esquecer a marcação do retorno do almoço e ter que pedir ajuste depois.

<p align="center">
  <img src="docs/screenshots/principal.png" alt="Tela principal com as marcações do dia" width="320">
  &nbsp;&nbsp;
  <img src="docs/screenshots/alarme.png" alt="Alarme na hora do ponto" width="320">
</p>

## O que ele faz

- Lembretes fixos de entrada, almoço, retorno e saída, configuráveis
- Alarme em tela cheia com soneca de 5 minutos, para não passar batido no meio de uma reunião
- Botão "Registrar Ponto Agora" que abre a URL do seu sistema de ponto
- Plano de jornada a partir da meta diária de horas
- Marcações manuais para acompanhar o dia
- Ícone na barra de menus, abertura no login e tema visual

Os dados ficam só no seu Mac. Não há servidor, conta nem coleta de nada.

## Rodar

```bash
npm install
npm start
```

## Gerar o app

```bash
npm run pack   # .app local, sem assinatura
npm run dist   # pacote de distribuição
```

Para distribuir fora do seu Mac é preciso assinar e notarizar. O passo a passo está em [docs/PUBLISHING.md](docs/PUBLISHING.md).

## Stack

Electron com `contextIsolation` e `sandbox` ligados, sem `nodeIntegration` no renderer. A comunicação com o processo principal passa por um `preload` com uma API mínima.

## Licença

MIT
