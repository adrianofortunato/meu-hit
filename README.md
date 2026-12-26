# Meu Hit

Jogo de cartas musical caseiro, só para uso pessoal: leia o QR Code, ouça a música no Spotify do celular e coloque a carta na linha do tempo.

**App do celular:** https://adrianofortunato.github.io/meu-hit/player/

## O que tem aqui

- `iniciar.bat`: abre o gerador de cartas no computador (precisa do XAMPP em `C:\xampp`, ou do PHP instalado).
- `dados/`: um JSON por baralho.
- `impressas.json`: registro das cartas que já saíram em PDF. Aparece depois do primeiro PDF.
- `config.json`: endereço do app, usado nos QR Codes.
- `player/`: o app do celular, publicado pelo GitHub Pages.

O app tem dois modos: 30 segundos (prévia do Deezer, com o nome escondido) e música inteira (abre no Spotify). Músicas novas funcionam direto no modo inteira; no de 30 segundos, só depois de um push, porque dependem do `player/cartas.json`.
