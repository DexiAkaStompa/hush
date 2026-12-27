# Hush Rust per Windows

La versione Windows usa un motore desktop in Rust e mantiene l'interfaccia,
i temi e le funzioni condivise di Hush. Android, macOS e Linux continuano a
ricevere i loro pacchetti esistenti.

Rust è il download principale di [hush.contact](https://hush.contact/) su
Windows x64. Per una nuova installazione puoi scaricare direttamente Hush Rust.

## Novità della 0.5.75

- **Linea** è il tema predefinito per le nuove installazioni. Se hai già un tema salvato lo mantieni. Per provare Linea, apri **Impostazioni → Aspetto → Linea**.
- In Linea puoi filtrare le conversazioni per messaggi non letti, preferiti e gruppi. Nelle chat a due trovi il profilo del contatto e i server in comune sulla destra.
- Passa il mouse su un messaggio per reagire con un clic. Nelle finestre strette puoi chiudere il profilo con Esc o facendo clic fuori dal pannello.

## Novità della 0.5.74

Su Windows la finestra risponde più rapidamente quando la sposti o ne trascini
i bordi. Con Liquid Glass, Hush sospende la rifrazione durante il
ridimensionamento e la ripristina appena la finestra raggiunge la nuova misura.

## Novità della 0.5.73

- Liquid Glass ha una nuova palette blu notte e un’icona coordinata su desktop e Android.
- Puoi aprire e chiudere l’elenco delle persone. Le azioni della chat sono raccolte nel menu con i tre puntini.
- Le chat distinguono i messaggi in attesa di decifratura dagli errori di lettura.
- La schermata di accesso e i controlli delle chiamate si adattano meglio alle finestre piccole.
- Se usi un altro tema, puoi provare Liquid Glass da Impostazioni → Aspetto.

## Novità della 0.5.72

Le chat mostrano subito gli ultimi 40 messaggi. I precedenti si aprono a
blocchi e il punto di lettura resta ancorato. Puoi selezionare il tema
**Abissi** in **Impostazioni → Aspetto**.

La paginazione, la gestione degli errori delle singole righe e parte della
palette derivano da [Cipherline Desktop](https://github.com/Cipherline-chat/cipherline-desktop)
e sono distribuite con licenza Apache 2.0.

## Novità della 0.5.71

La scrittura resta più fluida nelle chat lunghe, perché ogni tasto aggiorna il
campo di scrittura senza ricalcolare la cronologia. Su Windows Hush riduce il
budget di memoria solo quando la finestra è minimizzata e fuori chiamata.

## Novità della 0.5.70

**Linea** è disponibile in **Impostazioni → Aspetto**. Su desktop include una
colonna canali ridimensionabile, comandi di navigazione nella barra superiore,
ricerca nella testata e un pannello membri richiudibile. Nelle chat in chiamata,
la voce e il video restano sopra la cronologia. La pagina Ruoli a schermo intero
include ricerca, conteggio dei membri e accesso ai permessi predefiniti.

## Passaggio dal client attuale

1. Lascia che il client precedente si aggiorni alla **0.5.69 o successiva** e apri Hush con il tuo account.
2. Il client scarica e verifica Hush Rust automaticamente in background.
3. Premi **Installa e apri Hush Rust** quando compare l’avviso. Puoi anche aprire **Impostazioni → Aggiornamenti**.

Il trasferimento recupera automaticamente accesso, preferenze, suoni
personalizzati e accesso alla cronologia cifrata. Il profilo originale resta
conservato. Se il trasferimento si interrompe, Hush propone di riprovarlo
prima di aprire le chat. Non serve copiare cartelle o esportare chiavi private.

## Cosa cambia

- Meno codice da caricare prima dell'accesso; le parti delle chat vengono
  caricate quando servono e alcune operazioni iniziali procedono in parallelo.
- Budget della memoria ridotto quando la finestra è minimizzata, senza
  sospendere messaggi e connessioni. Le chiamate mantengono il budget normale.
- Download degli allegati a blocchi, senza accumulare tutto il file in RAM.
- Aggiornamenti Rust automatici con verifica della firma e della versione.
- Accesso ai vecchi allegati Drive tramite il servizio condiviso autenticato.

Nella prova controllata con finestra minimizzata, la memoria privata residente
è passata da circa **153 a 35 MiB**. È una misura della gestione della memoria
in background con una build di prova, non una promessa sui consumi di tutte
le schermate. Il primo confronto in primo piano non ha mostrato un vantaggio
significativo di RAM; nemmeno il tempo totale di avvio ha ancora un miglioramento
misurato con sufficiente affidabilità.

Chiamate, video, condivisione schermo con audio di sistema, riconnessione tramite
TURN, cronologia cifrata e trasferimento dei dati sono stati provati tra il
client Rust e quello esistente. Per condividere lo schermo viene usato il
selettore di Windows; abilita l'audio di sistema nel selettore quando serve.

Questa distribuzione è separata dal client precedente per conservare il
profilo originale durante il passaggio. Non è una build Rust per macOS o Linux.
