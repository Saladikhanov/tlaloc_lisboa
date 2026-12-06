# Contract: email content

Subjects (unchanged): guest `Reservation received - Tláloc Restaurant` / `Reserva recebida - Tláloc Restaurant`; staff `New reservation request`.

## Shared layout (600 px max, single column)

1. Preheader (hidden): one short summary line.
2. Header band (teal #0A2B36): mascot 48 px circle (alt "Tláloc") + wordmark "Tláloc" in paper text.
3. Body on paper #FBFBF8, teal text, 24 px side padding.
4. Footer band (teal), one item per line: "Tláloc Restaurant" (bold), "R. do Cruzeiro 1", "Alcântara, Lisbon" / "Alcântara, Lisboa", the phone `+351 21 809 3388` (tel link) and the site link. Soft paper text (#C9D3D6), links lime.

No gradients, emoji, shadows or rounded content blocks; buttons 2 px radius.

## Guest email (en / pt)

- Greeting: `Hi {name},` / `Olá {name},`
- Headline: `We received your reservation request` / `Recebemos o seu pedido de reserva`
- Sentence: `We will confirm it shortly. If you need to change anything, call us.` / `Vamos confirmar em breve. Se precisar de alterar algo, ligue-nos.`
- Details table rows: Name, Date (written out in the guest's language, e.g. "Saturday, 19 December 2026"), Time, Guests, Phone, Notes (omit Notes row when empty). Labels: `Name, Date, Time, Guests, Phone, Notes` / `Nome, Data, Hora, Convidados, Telefone, Notas`.
- Plain text: the same, in labelled lines, followed by the footer lines.

## Staff email (English)

- Headline: `New reservation request`
- Details table: Name, Date, Time, Guests, Phone (tel link), Notes.
- Button: `Confirm reservation` (chile #D62F25, white text, 2 px radius, min height 44 px, full width below 480 px), then `If the button does not work, open this link:` and the URL as text.
- Plain text: details lines, then `Confirm reservation:` and the URL.

## Colors (light / dark)

| Role | Light | Dark |
|---|---|---|
| Page (outside the card) | #F0F2EE | #0A2B36 |
| Card | #FBFBF8 | #12404F |
| Text | #0A2B36 | #FBFBF8 |
| Muted | #4F6168 | #C9D3D6 |
| Hairline | #D3D9D7 | #2C5866 |
| Button | #D62F25 / #FFFFFF | unchanged |
| Links (text) | #0A2B36 underlined | #C9E265 |
