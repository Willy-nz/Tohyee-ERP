# Features: E-signatures

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **E-signatures, the core** (docs/E-SIGNATURES.md):
  a signing request keeps the PDF's exact bytes and SHA-256, and a signer
  list (members matched by email, who can also sign in Tohyee). One-time
  links, emailed codes, typed or drawn signatures with "I agree to sign
  electronically", the time, IP address and browser. The signed copy adds a
  signature page and an audit certificate and is kept append-only; "Check a
  copy" re-hashes a file to say whether it's unchanged since signing.
  Voiding (with a reason) stops the links; documents never change after
  sending. Emails go through Settings › Email, and none are sent when it
  isn't set up. The AI can list and read signing requests, never sign.
  Not tried with a real customer's mailbox yet.
- **Signing the year-end accounts**: Reports › Financial
  statements sends the year's PDF to the directors or officers to sign (in
  order or any order; members can sign in Tohyee). The signed copy is kept
  with that year. A new version replaces the open request.
- **Signing staff paperwork**: employment agreements
  (an uploaded PDF, from the payroll employee, payroll access only) and
  farm safety inductions (written to a PDF with the farm's hazards and
  emergency details; each person signs their own, and signing adds their
  induction sign-off to the farm's safety records as "signed
  electronically").
- **Signing any PDF**: Sales › Signing lists every request,
  and "Send a document" sends an uploaded PDF to up to 20 people, in order
  or any order, with optional reminders (every day, 3 days or week; each
  reminder is a new link). "Send a new version" replaces a document.
