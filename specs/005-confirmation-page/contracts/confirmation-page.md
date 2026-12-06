# Contract: confirmation page

**URL**: `/{locale}/confirm/{v1|v2}/{token}` (`locale` is `en` or `pt`; alerts use `en`). The token is URL-encoded in the path.

**Head**: generic title (`Confirm reservation` / `Confirmar reserva`), `robots: noindex, nofollow`, `referrer: no-referrer`, no Open Graph or description containing booking data. `robots.ts` disallows `/en/confirm` and `/pt/confirm`.

**Layout**: `PublicNav`, `main#main-content`. Review: heading, one sentence, details list, Confirm button. Success: `status-band` with the mascot and summary. All others: heading, one sentence, optional summary, optional link or button.

## Details list (labels)

en: Name, Date (written out), Time, Guests, Phone (tel link), Notes (dash when empty)
pt: Nome, Data, Hora, Convidados, Telefone, Notas

## Copy (namespace `ConfirmPage`, sentence case)

| State | en title / body | pt title / body | Action |
|---|---|---|---|
| review | Confirm this reservation / Check the details, then confirm. Nothing changes until you press the button. | Confirmar esta reserva / Verifique os dados e confirme. Nada muda até carregar no botão. | Button: Confirm reservation / Confirmar reserva |
| confirmed | Reservation confirmed / The booking is now confirmed. | Reserva confirmada / A reserva está agora confirmada. | Link: Open the admin / Abrir o admin |
| already_confirmed | Already confirmed / This reservation was already confirmed. Nothing more to do. | Já confirmada / Esta reserva já estava confirmada. Não é preciso fazer mais nada. | Link: Open the admin / Abrir o admin |
| invalid | This link is invalid or has expired / Links work for 24 hours. Open the admin to confirm this reservation. | Esta ligação é inválida ou expirou / As ligações funcionam durante 24 horas. Abra o admin para confirmar esta reserva. | Link: Open the admin / Abrir o admin |
| not_found | Reservation not found / It may have been deleted. Open the admin to check. | Reserva não encontrada / Pode ter sido apagada. Abra o admin para verificar. | Link: Open the admin / Abrir o admin |
| cancelled | This reservation was cancelled / It cannot be confirmed from this link. Open the admin to change it. | Esta reserva foi cancelada / Não pode ser confirmada por esta ligação. Abra o admin para a alterar. | Link: Open the admin / Abrir o admin |
| no_show | This reservation was marked as no-show / It cannot be confirmed from this link. Open the admin to change it. | Esta reserva foi marcada como não compareceu / Não pode ser confirmada por esta ligação. Abra o admin para a alterar. | Link: Open the admin / Abrir o admin |
| archived | This reservation was archived / It cannot be confirmed from this link. Open the admin to find it. | Esta reserva foi arquivada / Não pode ser confirmada por esta ligação. Abra o admin para a encontrar. | Link: Open the admin / Abrir o admin |
| error | Could not confirm right now / Nothing was changed. Try again in a moment. | Não foi possível confirmar agora / Nada foi alterado. Tente novamente daqui a pouco. | Button: Try again / Tentar novamente |
| pending (button) | Confirming... | A confirmar... | button disabled |

## Behavior

- Opening the page never changes the booking.
- Pressing Confirm disables the button until the response arrives; the view then switches state without a reload.
- Keyboard: the button is focusable with a visible focus ring; the result is announced (`aria-live="polite"` on the state region).
- Reduced motion respected (no required animation).
