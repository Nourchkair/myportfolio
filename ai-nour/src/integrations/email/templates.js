const SITE_URL = 'https://nourchkair.com';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function cleanLine(value, max = 240) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function when(startUtc, timezone, language = 'en') {
  try {
    return new Intl.DateTimeFormat(language === 'fr' ? 'fr-CA' : 'en-CA', {
      dateStyle: 'full',
      timeStyle: 'short',
      timeZone: timezone || 'America/Toronto'
    }).format(new Date(startUtc));
  } catch {
    return new Date(startUtc).toUTCString();
  }
}

function layout({ heading, intro, rows = [], body = [], footer = [] }) {
  const rowHtml = rows.length
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin:18px 0">${rows.map(([label, value]) => `<tr><td style="padding:7px 0;color:#7d8a91;font-size:12px;letter-spacing:.08em;text-transform:uppercase;width:34%">${escapeHtml(label)}</td><td style="padding:7px 0;color:#eef4f6;font-size:14px">${escapeHtml(value)}</td></tr>`).join('')}</table>`
    : '';
  const bodyHtml = body.map((paragraph) => `<p style="margin:0 0 12px;color:#c8d1d5;font-size:15px;line-height:1.65">${escapeHtml(paragraph)}</p>`).join('');
  const footerHtml = footer.length
    ? `<div style="margin-top:24px;padding-top:16px;border-top:1px solid #26343d;color:#7d8a91;font-size:12px;line-height:1.6">${footer.map((line) => `<p style="margin:0 0 4px">${escapeHtml(line)}</p>`).join('')}</div>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#080d11;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif"><div style="max-width:600px;margin:0 auto;padding:28px 20px 40px"><div style="border:1px solid #26343d;background:#0d151b;border-radius:18px;padding:26px 24px"><p style="margin:0 0 6px;color:#ffd2a1;font-size:11px;letter-spacing:.16em;text-transform:uppercase">Nupa</p><h1 style="margin:0 0 14px;color:#ffffff;font-size:24px;line-height:1.25;letter-spacing:-.02em">${escapeHtml(heading)}</h1><p style="margin:0 0 12px;color:#c8d1d5;font-size:15px;line-height:1.65">${escapeHtml(intro)}</p>${bodyHtml}${rowHtml}${footerHtml}</div><p style="margin:16px 0 0;color:#66737a;font-size:11px;text-align:center">Nupa is an independent AI portfolio assistant operated by Nour Chkair. Nupa is not Nour Chkair and does not speak for him.</p></div></body></html>`;
}

function plain(lines) {
  return lines.filter((line) => line !== undefined).join('\n').trim();
}

export function inquiryAcknowledgement({ contact, inquiry }) {
  const fr = contact.locale === 'fr';
  const name = cleanLine(contact.full_name, 120);
  const summary = cleanLine(inquiry.summary, 1200);
  return {
    subject: fr ? 'Nupa — demande reçue' : 'Nupa — inquiry received',
    text: plain([
      fr ? `Bonjour ${name},` : `Hello ${name},`,
      '',
      fr ? 'Merci d’avoir communiqué avec Nour par l’intermédiaire de Nupa. Votre demande a été enregistrée pour examen.' : 'Thank you for contacting Nour through Nupa. Your inquiry has been recorded for review.',
      '',
      `${fr ? 'Résumé' : 'Summary'}: ${summary}`,
      '',
      fr ? 'Ceci est un accusé de réception automatisé. Nupa est un assistant de portfolio indépendant basé sur l’IA, exploité par Nour Chkair. Nupa n’est pas Nour Chkair et ne parle pas en son nom. Nour ou une personne de son équipe pourra vous répondre.' : 'This is an automated acknowledgement. Nupa is an independent AI portfolio assistant operated by Nour Chkair. Nupa is not Nour Chkair and does not speak for him. A reply will come from Nour or a human assistant.',
      '',
      SITE_URL
    ]),
    html: layout({
      heading: fr ? 'Demande reçue' : 'Inquiry received',
      intro: fr ? `Bonjour ${name}, merci d’avoir communiqué avec Nour par l’intermédiaire de Nupa. Votre demande a été enregistrée pour examen.` : `Hello ${name}, thank you for contacting Nour through Nupa. Your inquiry has been recorded for review.`,
      rows: [[fr ? 'Résumé' : 'Summary', summary]],
      footer: [fr ? 'Ceci est un accusé de réception automatisé.' : 'This is an automated acknowledgement.', fr ? 'Nupa est un assistant de portfolio indépendant basé sur l’IA, exploité par Nour Chkair. Nupa n’est pas Nour Chkair et ne parle pas en son nom.' : 'Nupa is an independent AI portfolio assistant operated by Nour Chkair. Nupa is not Nour Chkair and does not speak for him.']
    })
  };
}

export function internalInquiry({ contact, inquiry }) {
  const name = cleanLine(contact.full_name, 120);
  const email = cleanLine(contact.email, 254);
  const organization = cleanLine(contact.organization, 160);
  const inquiryType = cleanLine(inquiry.inquiry_type, 40);
  const summary = cleanLine(inquiry.summary, 1200);
  const submitted = inquiry.created_at ? when(inquiry.created_at, 'America/Toronto') : '';
  const rows = [
    ['Name', name],
    ['Email', email],
    ...(organization ? [['Company or organization', organization]] : []),
    ['Category', inquiryType],
    ...(submitted ? [['Submitted', submitted]] : []),
    ['Message', summary],
    ['Inquiry reference', inquiry.id]
  ];
  return {
    subject: `Nupa — new ${inquiryType || 'professional'} inquiry from ${name || email}`,
    text: plain([
      'New inquiry recorded by Nupa.',
      '',
      `Name: ${name}`,
      `Email: ${email}`,
      ...(organization ? [`Company or organization: ${organization}`] : []),
      `Category: ${inquiryType}`,
      ...(submitted ? [`Submitted: ${submitted}`] : []),
      '',
      'Message:',
      summary,
      '',
      `Inquiry reference: ${inquiry.id}`,
      '',
      `Reply directly to this email to respond to ${name || email}.`
    ]),
    html: layout({
      heading: 'New inquiry',
      intro: `Nupa recorded a new ${inquiryType || 'professional'} inquiry for review.`,
      rows,
      footer: [`Reply directly to this email to respond to ${name || email}.`, 'The private admin dashboard contains the full record and follow-up controls.']
    })
  };
}

export function appointmentConfirmation({ contact, booking }) {
  const fr = contact.locale === 'fr';
  const name = cleanLine(contact.full_name, 120);
  const start = when(booking.startUtc, booking.timezone, contact.locale);
  const meet = booking.meetLink || '';
  const duration = Math.max(1, Math.round((booking.endUtc - booking.startUtc) / 60_000));
  return {
    subject: fr ? 'Nupa — rendez-vous confirmé' : 'Nupa — appointment confirmed',
    text: plain([
      fr ? `Bonjour ${name},` : `Hello ${name},`,
      '',
      fr ? `Votre rendez-vous avec Nour, organisé par Nupa, est confirmé : ${start} (${booking.timezone || 'America/Toronto'}).` : `Your appointment with Nour is confirmed (arranged through Nupa) for ${start} (${booking.timezone || 'America/Toronto'}).`,
      `${fr ? 'Durée' : 'Duration'}: ${duration} ${fr ? 'minutes' : 'minutes'}.`,
      meet ? `Google Meet: ${meet}` : (fr ? 'Le lien Google Meet sera envoyé lorsqu’il sera vérifié.' : 'A Google Meet link will follow after it is verified.'),
      `${fr ? 'Référence du rendez-vous' : 'Appointment reference'}: ${booking.id}`,
      '',
      fr ? 'Pour reporter ou annuler, utilisez la gestion de rendez-vous dans Nupa. Si vous avez perdu l’accès au navigateur, choisissez « Récupérer un rendez-vous » et utilisez cette référence ainsi que l’adresse courriel du rendez-vous.' : 'To reschedule or cancel, use appointment management in Nupa. If you lost access to your browser, choose “Recover an appointment” and use this reference and the appointment email address.',
      '',
      fr ? 'Nupa est un assistant de portfolio indépendant basé sur l’IA, exploité par Nour Chkair. Nupa n’est pas Nour Chkair et ne parle pas en son nom.' : 'Nupa is an independent AI portfolio assistant operated by Nour Chkair. Nupa is not Nour Chkair and does not speak for him.'
    ]),
    html: layout({
      heading: fr ? 'Rendez-vous confirmé' : 'Appointment confirmed',
      intro: fr ? `Bonjour ${name}, votre rendez-vous avec Nour, organisé par Nupa, est confirmé.` : `Hello ${name}, your appointment with Nour is confirmed (arranged through Nupa).`,
      rows: [[fr ? 'Date et heure' : 'Date and time', `${start} (${booking.timezone || 'America/Toronto'})`], [fr ? 'Durée' : 'Duration', `${duration} minutes`], ['Google Meet', meet || (fr ? 'En attente de vérification' : 'Awaiting verification')], [fr ? 'Référence' : 'Reference', booking.id]],
      footer: [fr ? 'Pour reporter ou annuler, utilisez la gestion de rendez-vous dans Nupa. En cas de perte d’accès au navigateur, sélectionnez « Récupérer un rendez-vous » avec cette référence et l’adresse courriel d’origine.' : 'To reschedule or cancel, use appointment management in Nupa. If you lose browser access, choose “Recover an appointment” with this reference and the original appointment email.', fr ? 'Nupa est un assistant de portfolio indépendant basé sur l’IA, exploité par Nour Chkair. Nupa n’est pas Nour Chkair et ne parle pas en son nom.' : 'Nupa is an independent AI portfolio assistant operated by Nour Chkair. Nupa is not Nour Chkair and does not speak for him.']
    })
  };
}

export function appointmentRescheduled({ contact, booking }) {
  const fr = contact.locale === 'fr';
  const name = cleanLine(contact.full_name, 120);
  const start = when(booking.startUtc, booking.timezone, contact.locale);
  const meet = booking.meetLink || '';
  return {
    subject: fr ? 'Nupa — rendez-vous reporté' : 'Nupa — appointment rescheduled',
    text: plain([
      fr ? `Bonjour ${name},` : `Hello ${name},`,
      '',
      fr ? `Votre rendez-vous avec Nour, organisé par Nupa, a été reporté au ${start} (${booking.timezone || 'America/Toronto'}).` : `Your appointment with Nour has been moved (arranged through Nupa) to ${start} (${booking.timezone || 'America/Toronto'}).`,
      meet ? `Google Meet: ${meet}` : 'A Google Meet link will follow.',
      `${fr ? 'Durée' : 'Duration'}: ${Math.max(1, Math.round((booking.endUtc - booking.startUtc) / 60_000))} minutes.`,
      `${fr ? 'Référence du rendez-vous' : 'Appointment reference'}: ${booking.id}`,
      '',
      fr ? 'Nupa est un assistant de portfolio indépendant basé sur l’IA, exploité par Nour Chkair. Nupa n’est pas Nour Chkair et ne parle pas en son nom.' : 'Nupa is an independent AI portfolio assistant operated by Nour Chkair. Nupa is not Nour Chkair and does not speak for him.'
    ]),
    html: layout({
      heading: fr ? 'Rendez-vous reporté' : 'Appointment rescheduled',
      intro: fr ? `Bonjour ${name}, votre rendez-vous a été reporté.` : `Hello ${name}, your appointment has been moved.`,
      rows: [[fr ? 'Nouvelle heure' : 'New time', `${start} (${booking.timezone || 'America/Toronto'})`], [fr ? 'Durée' : 'Duration', `${Math.max(1, Math.round((booking.endUtc - booking.startUtc) / 60_000))} minutes`], ['Google Meet', meet || (fr ? 'En attente de vérification' : 'Awaiting verification')], [fr ? 'Référence' : 'Reference', booking.id]],
      footer: [fr ? 'Nupa est un assistant de portfolio indépendant basé sur l’IA, exploité par Nour Chkair. Nupa n’est pas Nour Chkair et ne parle pas en son nom.' : 'Nupa is an independent AI portfolio assistant operated by Nour Chkair. Nupa is not Nour Chkair and does not speak for him.']
    })
  };
}

export function appointmentCancelled({ contact, booking }) {
  const fr = contact.locale === 'fr';
  const name = cleanLine(contact.full_name, 120);
  return {
    subject: fr ? 'Nupa — rendez-vous annulé' : 'Nupa — appointment cancelled',
    text: plain([
      fr ? `Bonjour ${name},` : `Hello ${name},`,
      '',
      fr ? 'Votre rendez-vous avec Nour, organisé par Nupa, a été annulé.' : 'Your appointment with Nour has been cancelled (arranged through Nupa).',
      `${fr ? 'Référence du rendez-vous' : 'Appointment reference'}: ${booking.id}`,
      fr ? 'Vous pouvez utiliser Nupa pour demander un nouveau rendez-vous.' : 'You can use Nupa to request a new appointment.',
      '',
      fr ? 'Nupa est un assistant de portfolio indépendant basé sur l’IA, exploité par Nour Chkair. Nupa n’est pas Nour Chkair et ne parle pas en son nom.' : 'Nupa is an independent AI portfolio assistant operated by Nour Chkair. Nupa is not Nour Chkair and does not speak for him.'
    ]),
    html: layout({
      heading: fr ? 'Rendez-vous annulé' : 'Appointment cancelled',
      intro: fr ? `Bonjour ${name}, votre rendez-vous avec Nour, organisé par Nupa, a été annulé.` : `Hello ${name}, your appointment with Nour has been cancelled (arranged through Nupa).`,
      rows: [[fr ? 'Référence' : 'Reference', booking.id]],
      footer: [fr ? 'Vous pouvez utiliser Nupa pour demander un nouveau rendez-vous.' : 'You can use Nupa to request a new appointment.', fr ? 'Nupa est un assistant de portfolio indépendant basé sur l’IA, exploité par Nour Chkair. Nupa n’est pas Nour Chkair et ne parle pas en son nom.' : 'Nupa is an independent AI portfolio assistant operated by Nour Chkair. Nupa is not Nour Chkair and does not speak for him.']
    })
  };
}

export function appointmentReminder({ contact, booking, leadHours }) {
  const fr = contact.locale === 'fr';
  const name = cleanLine(contact.full_name, 120);
  const start = when(booking.startUtc, booking.timezone, contact.locale);
  const meet = booking.meetLink || '';
  return {
    subject: fr ? `Nupa — rappel de rendez-vous (${leadHours} h)` : `Nupa — appointment reminder (${leadHours} hours)`,
    text: plain([
      fr ? `Bonjour ${name},` : `Hello ${name},`,
      '',
      fr ? `Rappel : votre rendez-vous avec Nour, organisé par Nupa, approche dans environ ${leadHours} h : ${start} (${booking.timezone || 'America/Toronto'}).` : `A reminder that your appointment with Nour, arranged through Nupa, is coming up in about ${leadHours} hour${leadHours === 1 ? '' : 's'}: ${start} (${booking.timezone || 'America/Toronto'}).`,
      meet ? `Google Meet: ${meet}` : '',
      `${fr ? 'Référence du rendez-vous' : 'Appointment reference'}: ${booking.id}`,
      '',
      fr ? 'Pour reporter ou annuler, utilisez la gestion de rendez-vous dans Nupa.' : 'To reschedule or cancel, use appointment management in Nupa.',
      '',
      fr ? 'Nupa est un assistant de portfolio indépendant basé sur l’IA, exploité par Nour Chkair. Nupa n’est pas Nour Chkair et ne parle pas en son nom.' : 'Nupa is an independent AI portfolio assistant operated by Nour Chkair. Nupa is not Nour Chkair and does not speak for him.'
    ]),
    html: layout({
      heading: fr ? `Rendez-vous dans ${leadHours} h` : `Appointment in ${leadHours} hour${leadHours === 1 ? '' : 's'}`,
      intro: fr ? `Bonjour ${name}, votre rendez-vous avec Nour, organisé par Nupa, approche.` : `Hello ${name}, your appointment with Nour, arranged through Nupa, is coming up.`,
      rows: [[fr ? 'Date et heure' : 'When', `${start} (${booking.timezone || 'America/Toronto'})`], ['Google Meet', meet || (fr ? 'En attente de vérification' : 'Awaiting verification')], [fr ? 'Référence' : 'Reference', booking.id]],
      footer: [fr ? 'Pour reporter ou annuler, utilisez la gestion de rendez-vous dans Nupa.' : 'To reschedule or cancel, use appointment management in Nupa.', fr ? 'Nupa est un assistant de portfolio indépendant basé sur l’IA, exploité par Nour Chkair. Nupa n’est pas Nour Chkair et ne parle pas en son nom.' : 'Nupa is an independent AI portfolio assistant operated by Nour Chkair. Nupa is not Nour Chkair and does not speak for him.']
    })
  };
}

export function appointmentRecoveryVerification({ code, locale = 'en' }) {
  const fr = locale === 'fr';
  return {
    subject: fr ? 'Nupa — code de vérification de rendez-vous' : 'Nupa — appointment verification code',
    text: plain([
      fr ? `Votre code de vérification Nupa est : ${code}` : `Your Nupa verification code is: ${code}`,
      fr ? 'Ce code expire dans 10 minutes et ne peut être utilisé qu’une fois. Si vous n’avez pas demandé cette vérification, ignorez ce message.' : 'This code expires in 10 minutes and can be used once. If you did not request this verification, ignore this message.',
      '',
      fr ? 'Ce code ne modifie pas votre rendez-vous. Chaque report ou annulation exige une vérification distincte et une confirmation explicite.' : 'This code does not change your appointment. Every reschedule or cancellation requires a separate review and explicit confirmation.'
    ]),
    html: layout({
      heading: fr ? 'Vérifier votre rendez-vous' : 'Verify your appointment',
      intro: fr ? 'Saisissez ce code dans Nupa pour accéder temporairement à ce rendez-vous.' : 'Enter this code in Nupa to get temporary access to this appointment.',
      rows: [[fr ? 'Code de vérification' : 'Verification code', code]],
      footer: [fr ? 'Ce code expire dans 10 minutes et ne peut être utilisé qu’une fois. Ignorez ce message si vous n’avez rien demandé.' : 'This code expires in 10 minutes and can be used once. Ignore this message if you did not request it.', fr ? 'Le code ne modifie pas le rendez-vous. Les changements nécessitent une confirmation explicite distincte.' : 'The code does not change the appointment. Changes require separate explicit confirmation.']
    })
  };
}

export function internalAppointment({ contact, booking, event }) {
  const name = cleanLine(contact.full_name, 120);
  const email = cleanLine(contact.email, 254);
  const organization = cleanLine(contact.organization, 160);
  const start = booking.start_utc ? when(booking.start_utc, booking.timezone) : '';
  return {
    subject: `Nupa — appointment ${event}: ${name || email}`,
    text: plain([
      `Appointment ${event}.`,
      '',
      `Name: ${name}`,
      `Email: ${email}`,
      ...(organization ? [`Company or organization: ${organization}`] : []),
      ...(start ? [`Meeting time: ${start} (${booking.timezone || 'America/Toronto'})`] : []),
      `Appointment reference: ${booking.id}`,
      '',
      `Reply directly to this email to respond to ${name || email}.`
    ]),
    html: layout({
      heading: `Appointment ${event}`,
      intro: `The appointment with ${name || email} is ${event}.`,
      rows: [
        ['Name', name],
        ['Email', email],
        ...(organization ? [['Company or organization', organization]] : []),
        ...(start ? [['Meeting time', `${start} (${booking.timezone || 'America/Toronto'})`]] : []),
        ['Appointment reference', booking.id]
      ],
      footer: [`Reply directly to this email to respond to ${name || email}.`, 'The private admin dashboard contains the full record.']
    })
  };
}
