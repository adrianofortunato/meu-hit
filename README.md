# Meu Hit

Jogo de cartas musical caseiro, só para uso pessoal: leia o QR Code, ouça a música sem ver o nome e coloque a carta na linha do tempo.

**App do celular:** https://adrianofortunato.github.io/meu-hit/player/

## O que tem aqui

- `iniciar.bat`: abre o gerador de cartas no computador (precisa do XAMPP em `C:\xampp`, ou do PHP instalado).
- `dados/`: um JSON por baralho.
- `impressas.json`: registro das cartas que já saíram em PDF. Aparece depois do primeiro PDF.
- `config.json`: endereço do app, usado nos QR Codes.
- `player/`: o app do celular, publicado pelo GitHub Pages.
- `player/config.json`: Client ID do Spotify, para tocar músicas inteiras com conta Premium.

O app toca qualquer carta pelo código que está no QR, então músicas novas funcionam sem publicar de novo.
