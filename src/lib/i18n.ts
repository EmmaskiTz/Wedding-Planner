// Interface text in Swahili (default) and English. Every key has both.
// Use {name} placeholders for values.

export type Lang = 'sw' | 'en';

const dict = {
  // navigation
  'nav.home': { sw: 'Nyumbani', en: 'Home' },
  'nav.pledges': { sw: 'Michango', en: 'Pledges' },
  'nav.budget': { sw: 'Bajeti', en: 'Budget' },
  'nav.checklist': { sw: 'Kazi', en: 'Checklist' },
  'nav.guests': { sw: 'Wageni', en: 'Guests' },
  'nav.settings': { sw: 'Mipangilio', en: 'Settings' },
  'heading.home': { sw: 'Mpango wa Harusi', en: 'Wedding Planner' },
  'heading.pledges': { sw: 'Michango na Malipo', en: 'Pledges and Payments' },
  'heading.budget': { sw: 'Bajeti', en: 'Budget' },
  'heading.checklist': { sw: 'Orodha ya Kazi', en: 'Checklist' },
  'heading.guests': { sw: 'Orodha ya Wageni', en: 'Guest List' },
  'heading.settings': { sw: 'Mipangilio', en: 'Settings' },

  // common
  'common.save': { sw: 'Hifadhi', en: 'Save' },
  'common.saving': { sw: 'Inahifadhi...', en: 'Saving...' },
  'common.cancel': { sw: 'Ghairi', en: 'Cancel' },
  'common.delete': { sw: 'Futa', en: 'Delete' },
  'common.edit': { sw: 'Hariri', en: 'Edit' },
  'common.close': { sw: 'Funga', en: 'Close' },
  'common.add': { sw: 'Ongeza', en: 'Add' },
  'common.search': { sw: 'Tafuta', en: 'Search' },
  'common.all': { sw: 'Zote', en: 'All' },
  'common.anyone': { sw: 'Yeyote', en: 'Anyone' },
  'common.from': { sw: 'Kuanzia', en: 'From' },
  'common.to': { sw: 'Hadi', en: 'To' },
  'common.note': { sw: 'Maelezo', en: 'Note' },
  'common.optional': { sw: 'si lazima', en: 'optional' },
  'common.share': { sw: 'Shiriki WhatsApp', en: 'Share to WhatsApp' },
  'common.clear': { sw: 'Futa vichujio', en: 'Clear filters' },
  'common.loading': { sw: 'Inapakia...', en: 'Loading...' },
  'common.retry': { sw: 'Jaribu tena', en: 'Try again' },
  'common.yes_delete': { sw: 'Ndiyo, futa', en: 'Yes, delete' },
  'common.date': { sw: 'Tarehe', en: 'Date' },
  'common.amount': { sw: 'Kiasi (TZS)', en: 'Amount (TZS)' },
  'common.method': { sw: 'Njia ya malipo', en: 'Payment method' },
  'common.recorded_by': { sw: 'Imerekodiwa na', en: 'Recorded by' },
  'common.by': { sw: 'na {name}', en: 'by {name}' },
  'common.name': { sw: 'Jina', en: 'Name' },
  'common.phone': { sw: 'Namba ya simu', en: 'Phone number' },
  'common.side': { sw: 'Upande', en: 'Side' },
  'common.more': { sw: 'Onyesha zaidi', en: 'Show more' },
  'common.saved': { sw: 'Imehifadhiwa', en: 'Saved' },
  'common.deleted': { sw: 'Imefutwa', en: 'Deleted' },
  'common.none': { sw: 'Hakuna', en: 'None' },

  'side.groom': { sw: 'Bwana harusi', en: 'Groom' },
  'side.bride': { sw: 'Bibi harusi', en: 'Bride' },
  'side.both': { sw: 'Pande zote', en: 'Both sides' },

  'method.mpesa': { sw: 'M-Pesa', en: 'M-Pesa' },
  'method.tigopesa': { sw: 'Mixx by Yas (Tigo Pesa)', en: 'Mixx by Yas (Tigo Pesa)' },
  'method.airtel': { sw: 'Airtel Money', en: 'Airtel Money' },
  'method.halopesa': { sw: 'HaloPesa', en: 'HaloPesa' },
  'method.cash': { sw: 'Taslimu', en: 'Cash' },
  'method.bank': { sw: 'Benki', en: 'Bank' },
  'method.other': { sw: 'Nyingine', en: 'Other' },

  // header, access
  'access.unlock': { sw: 'Fungua kuhariri', en: 'Unlock editing' },
  'access.lock': { sw: 'Funga', en: 'Lock' },
  'access.as': { sw: 'Unahariri kama {name}', en: 'Editing as {name}' },
  'access.admin': { sw: 'Msimamizi', en: 'Admin' },
  'access.operator': { sw: 'Mhariri', en: 'Operator' },
  'access.title': { sw: 'Fungua kuhariri', en: 'Unlock editing' },
  'access.intro': {
    sw: 'Kwa wahariri walioidhinishwa tu. Weka namba yako ya simu na PIN uliyopewa na msimamizi. Simu hii itabaki wazi hadi ubonyeze Funga.',
    en: 'For approved operators only. Enter your phone number and the PIN the admin gave you. This phone stays unlocked until you tap Lock.',
  },
  'access.pin': { sw: 'PIN (tarakimu 4)', en: 'PIN (4 digits)' },
  'access.go': { sw: 'Fungua', en: 'Unlock' },
  'access.bad': { sw: 'Namba ya simu au PIN si sahihi.', en: 'Wrong phone number or PIN.' },
  'access.bad_left': { sw: 'Namba ya simu au PIN si sahihi. Majaribio {n} yamebaki.', en: 'Wrong phone number or PIN. {n} tries left.' },
  'access.locked': {
    sw: 'Majaribio mengi mno. Namba hii imefungwa hadi {time}.',
    en: 'Too many tries. This number is locked until {time}.',
  },
  'access.welcome': { sw: 'Karibu, {name}', en: 'Welcome, {name}' },
  'access.locked_done': { sw: 'Simu hii imefungwa. Unaona kama mgeni.', en: 'This phone is locked. You now see the viewer page.' },
  'access.expired': {
    sw: 'Ruhusa ya kuhariri kwenye simu hii imeondolewa. Fungua tena.',
    en: 'Editing on this phone was switched off. Unlock again.',
  },
  'access.lock_confirm': {
    sw: 'Funga simu hii? Utahitaji namba ya simu na PIN kuhariri tena.',
    en: 'Lock this phone? You will need your phone number and PIN to edit again.',
  },
  'access.viewer_note': {
    sw: 'Majina na kiasi cha kila mchangiaji vinaonekana kwa wahariri wa kamati tu.',
    en: 'Names and amounts per contributor are visible to committee operators only.',
  },

  // status line
  'status.offline': {
    sw: 'Hakuna mtandao. Unaona taarifa zilizohifadhiwa {time}. Mabadiliko hayawezi kuhifadhiwa sasa.',
    en: 'No connection. Showing data saved {time}. Changes cannot be saved right now.',
  },
  'status.offline_nodata': { sw: 'Hakuna mtandao na hakuna taarifa zilizohifadhiwa bado.', en: 'No connection and no saved data yet.' },
  'status.not_saved': { sw: 'Hakuna mtandao, haijahifadhiwa. Jaribu tena ukiwa na mtandao.', en: 'No connection, not saved. Try again when you are online.' },
  'status.updated': { sw: 'Imesasishwa {time}', en: 'Updated {time}' },
  'status.setup_title': { sw: 'Programu bado haijaunganishwa', en: 'The app is not connected yet' },
  'status.setup_body': {
    sw: 'Weka VITE_SUPABASE_URL na VITE_SUPABASE_ANON_KEY (angalia README).',
    en: 'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see the README).',
  },

  // errors from the server
  'err.not_authorized': { sw: 'Ruhusa ya kuhariri imeisha. Fungua tena.', en: 'Your editing access has ended. Unlock again.' },
  'err.admin_only': { sw: 'Msimamizi tu anaweza kufanya hivi.', en: 'Only an admin can do this.' },
  'err.not_found': { sw: 'Haipatikani. Huenda imefutwa na mtu mwingine.', en: 'Not found. Someone else may have deleted it.' },
  'err.required': { sw: 'Jaza sehemu zinazohitajika.', en: 'Fill in the required fields.' },
  'err.too_long': { sw: 'Maandishi ni marefu mno.', en: 'The text is too long.' },
  'err.invalid_amount': { sw: 'Weka kiasi sahihi.', en: 'Enter a valid amount.' },
  'err.invalid_date': { sw: 'Weka tarehe sahihi.', en: 'Enter a valid date.' },
  'err.invalid_pin': { sw: 'PIN lazima iwe tarakimu 4.', en: 'The PIN must be 4 digits.' },
  'err.invalid_phone': { sw: 'Weka namba ya simu sahihi.', en: 'Enter a valid phone number.' },
  'err.phone_taken': { sw: 'Namba hii tayari ina mhariri.', en: 'This number already belongs to an operator.' },
  'err.last_admin': { sw: 'Lazima abaki angalau msimamizi mmoja.', en: 'There must always be at least one active admin.' },
  'err.category_has_expenses': {
    sw: 'Kundi hili lina matumizi. Futa au hamisha matumizi kwanza.',
    en: 'This category has expenses. Delete or move them first.',
  },
  'err.not_deleted': { sw: 'Tayari imerejeshwa.', en: 'Already restored.' },
  'err.unknown': { sw: 'Hitilafu imetokea. Jaribu tena.', en: 'Something went wrong. Please try again.' },

  // home
  'home.days_to_go': { sw: 'Siku zilizobaki', en: 'Days to go' },
  'home.today': { sw: 'Ni leo!', en: 'It is today!' },
  'home.no_date': { sw: 'Tarehe bado haijapangwa', en: 'Date not set yet' },
  'home.next_up': { sw: 'Kinachofuata', en: 'Next up' },
  'home.notices': { sw: 'Matangazo', en: 'Notices' },
  'home.no_notices': { sw: 'Hakuna tangazo kwa sasa.', en: 'No announcements right now.' },
  'home.add_notice': { sw: 'Tangazo jipya', en: 'New notice' },
  'home.pinned': { sw: 'Limebandikwa', en: 'Pinned' },
  'home.tasks_done': { sw: 'Kazi zilizokamilika', en: 'Tasks done' },
  'home.budget_spent': { sw: 'Bajeti iliyotumika', en: 'Budget spent' },
  'home.guests_confirmed': { sw: 'Wageni waliothibitisha', en: 'Guests confirmed' },
  'home.cash_funded': { sw: 'Bajeti iliyofadhiliwa (fedha)', en: 'Budget funded (cash)' },
  'home.share_summary': { sw: 'Shiriki muhtasari WhatsApp', en: 'Share summary to WhatsApp' },

  // notice form
  'notice.title': { sw: 'Kichwa', en: 'Title' },
  'notice.title_ph': { sw: 'mf. Kikao cha kamati', en: 'e.g. Committee meeting' },
  'notice.when': { sw: 'Lini', en: 'When' },
  'notice.place': { sw: 'Mahali', en: 'Place' },
  'notice.body': { sw: 'Ujumbe mfupi', en: 'Short message' },
  'notice.pinned': { sw: 'Bandika juu', en: 'Pin to top' },
  'notice.edit': { sw: 'Hariri tangazo', en: 'Edit notice' },
  'notice.new': { sw: 'Tangazo jipya', en: 'New notice' },
  'notice.expiry_hint': {
    sw: 'Tangazo lenye tarehe litaondoka siku inayofuata baada ya tarehe hiyo.',
    en: 'A dated notice disappears the day after its date.',
  },
  'notice.delete_confirm': { sw: 'Futa tangazo hili?', en: 'Delete this notice?' },

  // against the budget
  'pool.title': { sw: 'Ukilinganisha na bajeti', en: 'Against the budget' },
  'pool.planned': { sw: 'Bajeti iliyopangwa', en: 'Budget planned' },
  'pool.pledged': { sw: 'Ahadi', en: 'Pledged' },
  'pool.received': { sw: 'Zilizopokelewa', en: 'Received' },
  'pool.spent': { sw: 'Matumizi', en: 'Spent' },
  'pool.pledges_cover': { sw: 'Ahadi zinagharamia', en: 'Pledges cover' },
  'pool.cash_covers': { sw: 'Fedha zinagharamia', en: 'Cash received covers' },
  'pool.to_collect': { sw: 'Bado kukusanywa', en: 'Still to collect' },
  'pool.shortfall': { sw: 'Upungufu (bajeti toa ahadi)', en: 'Shortfall (budget minus pledges)' },
  'pool.surplus': { sw: 'Ziada juu ya bajeti', en: 'Surplus over budget' },
  'pool.cash_on_hand': { sw: 'Fedha mkononi (zilizopokelewa toa matumizi)', en: 'Cash on hand (received minus spent)' },
  'pool.of_budget': { sw: 'ya bajeti', en: 'of budget' },

  // pledges
  'pledges.contributors': { sw: 'Wachangiaji', en: 'Contributors' },
  'pledges.payments': { sw: 'Malipo', en: 'Payments' },
  'pledges.add_contributor': { sw: 'Mchangiaji mpya', en: 'New contributor' },
  'pledges.add_payment': { sw: 'Rekodi malipo', en: 'Record payment' },
  'pledges.pledged': { sw: 'Ahadi', en: 'Pledged' },
  'pledges.received': { sw: 'Amelipa', en: 'Received' },
  'pledges.balance': { sw: 'Salio', en: 'Balance' },
  'pledges.extra': { sw: 'Ziada', en: 'Extra' },
  'pledges.count_summary': {
    sw: 'Wachangiaji {n} · {paid} wamekamilisha · {partly} sehemu · {none} bado',
    en: '{n} contributors · {paid} paid in full · {partly} partly · {none} not paid',
  },
  'pledges.empty': {
    sw: 'Hakuna michango bado. Ongeza mchangiaji na ahadi yake, kisha rekodi malipo yanapoingia.',
    en: 'No pledges yet. Add a contributor and what they pledged, then record payments as they come in.',
  },
  'pledges.no_match': { sw: 'Hakuna kinacholingana na vichujio.', en: 'Nothing matches these filters.' },
  'pledges.search_ph': { sw: 'Tafuta jina', en: 'Search by name' },
  'pledges.sort': { sw: 'Panga kwa', en: 'Sort by' },
  'pledges.sort_balance': { sw: 'Salio kubwa kwanza', en: 'Largest balance first' },
  'pledges.sort_pledged': { sw: 'Ahadi kubwa kwanza', en: 'Largest pledge first' },
  'pledges.sort_name': { sw: 'Jina (A hadi Z)', en: 'Name (A to Z)' },
  'pledges.sort_recent': { sw: 'Walioongezwa karibuni', en: 'Recently added' },
  'pledges.payments_total': { sw: 'Malipo {n} · {amount}', en: '{n} payments · {amount}' },
  'pledges.no_payments': { sw: 'Hakuna malipo bado.', en: 'No payments yet.' },
  'pledges.payment_history': { sw: 'Historia ya malipo', en: 'Payment history' },
  'pledges.share_balance': { sw: 'Tuma salio WhatsApp', en: 'Send balance on WhatsApp' },
  'pledges.delete_confirm': {
    sw: 'Futa {name} na malipo yake yote? Msimamizi anaweza kurejesha baadaye.',
    en: 'Delete {name} and all their payments? An admin can restore them later.',
  },
  'pledges.delete_payment_confirm': { sw: 'Futa malipo haya ya {amount}?', en: 'Delete this payment of {amount}?' },
  'pledges.group': { sw: 'Kundi', en: 'Group' },
  'pledges.group_ph': { sw: 'mf. Familia, Marafiki, Kanisa', en: 'e.g. Family, Friends, Church' },
  'pledges.pledge_amount': { sw: 'Ahadi (TZS)', en: 'Pledged (TZS)' },
  'pledges.pledge_hint': { sw: 'Weka 0 kama ametoa bila ahadi.', en: 'Use 0 for a gift without a pledge.' },
  'pledges.phone_hint': { sw: 'Inaonekana kwa wahariri tu.', en: 'Visible to operators only.' },
  'pledges.name_ph': { sw: 'mf. Mjomba Joseph', en: 'e.g. Uncle Joseph' },
  'pledges.edit_contributor': { sw: 'Hariri mchangiaji', en: 'Edit contributor' },
  'pledges.edit_payment': { sw: 'Hariri malipo', en: 'Edit payment' },
  'pledges.reference': { sw: 'Namba ya muamala', en: 'Transaction reference' },
  'pledges.contributor': { sw: 'Mchangiaji', en: 'Contributor' },
  'pledges.choose_contributor': { sw: 'Chagua mchangiaji', en: 'Choose a contributor' },
  'pledges.new_contributor_inline': { sw: 'Mchangiaji mpya bila ahadi', en: 'New contributor without a pledge' },
  'pledges.viewer_counts': { sw: 'Hali ya michango', en: 'Pledge status' },

  'pstatus.not_paid': { sw: 'Hajalipa', en: 'Not paid' },
  'pstatus.partly': { sw: 'Amelipa sehemu', en: 'Partly paid' },
  'pstatus.paid': { sw: 'Amekamilisha', en: 'Paid in full' },
  'pstatus.overpaid': { sw: 'Amezidisha', en: 'Overpaid' },
  'pstatus.no_pledge': { sw: 'Bila ahadi', en: 'Paid, no pledge' },
  'pstatus.empty': { sw: 'Hakuna ahadi bado', en: 'No pledge yet' },

  // budget
  'budget.planned': { sw: 'Iliyopangwa', en: 'Planned' },
  'budget.spent': { sw: 'Imetumika', en: 'Spent' },
  'budget.remaining': { sw: 'Kilichobaki', en: 'Remaining' },
  'budget.over': { sw: 'Imezidi', en: 'Over' },
  'budget.categories': { sw: 'Makundi ya bajeti', en: 'Budget categories' },
  'budget.add_category': { sw: 'Kundi jipya', en: 'New category' },
  'budget.add_expense': { sw: 'Rekodi matumizi', en: 'Record expense' },
  'budget.expenses': { sw: 'Matumizi', en: 'Expenses' },
  'budget.no_expenses': { sw: 'Hakuna matumizi bado.', en: 'No expenses yet.' },
  'budget.category': { sw: 'Kundi', en: 'Category' },
  'budget.category_name': { sw: 'Jina la kundi', en: 'Category name' },
  'budget.planned_amount': { sw: 'Kiasi kilichopangwa (TZS)', en: 'Planned amount (TZS)' },
  'budget.vendor': { sw: 'Mtoa huduma', en: 'Vendor' },
  'budget.vendor_ph': { sw: 'mf. Ukumbi wa Hekima', en: 'e.g. Hekima Garden' },
  'budget.edit_category': { sw: 'Hariri kundi', en: 'Edit category' },
  'budget.edit_expense': { sw: 'Hariri matumizi', en: 'Edit expense' },
  'budget.delete_category_confirm': { sw: 'Futa kundi "{name}"?', en: 'Delete the category "{name}"?' },
  'budget.delete_expense_confirm': { sw: 'Futa matumizi haya ya {amount}?', en: 'Delete this expense of {amount}?' },
  'budget.filter_category': { sw: 'Kundi lolote', en: 'Any category' },
  'budget.viewer_note': {
    sw: 'Maelezo ya kila matumizi yanaonekana kwa wahariri tu.',
    en: 'Individual expense details are visible to operators only.',
  },

  // checklist
  'tasks.progress': { sw: '{done} kati ya {total} zimekamilika · {pct}%', en: '{done} of {total} done · {pct}%' },
  'tasks.add': { sw: 'Kazi mpya', en: 'New task' },
  'tasks.label': { sw: 'Kazi', en: 'Task' },
  'tasks.phase': { sw: 'Hatua', en: 'Phase' },
  'tasks.phase_ph': { sw: 'mf. Maandalizi', en: 'e.g. Bookings' },
  'tasks.edit': { sw: 'Hariri kazi', en: 'Edit task' },
  'tasks.other': { sw: 'Nyingine', en: 'Other' },
  'tasks.delete_confirm': { sw: 'Futa kazi hii?', en: 'Delete this task?' },
  'tasks.empty': { sw: 'Hakuna kazi bado.', en: 'No tasks yet.' },

  // guests
  'guests.summary': {
    sw: 'Walioalikwa {total} · {confirmed} wamethibitisha · {pending} bado · {declined} wamekataa',
    en: '{total} invited · {confirmed} confirmed · {pending} pending · {declined} declined',
  },
  'guests.invited': { sw: 'Walioalikwa', en: 'Invited' },
  'guests.name_ph': { sw: 'mf. Shangazi Neema', en: 'e.g. Aunt Neema' },
  'guests.add': { sw: 'Ongeza mgeni', en: 'Add guest' },
  'guests.empty': { sw: 'Hakuna wageni bado. Ongeza jina la kwanza.', en: 'No guests yet. Add the first name above.' },
  'guests.delete_confirm': { sw: 'Ondoa {name} kwenye orodha?', en: 'Remove {name} from the list?' },
  'guests.change_rsvp': { sw: '{name}: {status}. Badilisha', en: '{name}: {status}. Change' },
  'guests.viewer_note': {
    sw: 'Majina ya wageni yanaonekana kwa wahariri tu.',
    en: 'Guest names are visible to operators only.',
  },
  'rsvp.pending': { sw: 'Bado', en: 'Pending' },
  'rsvp.confirmed': { sw: 'Amethibitisha', en: 'Confirmed' },
  'rsvp.declined': { sw: 'Amekataa', en: 'Declined' },

  // settings
  'settings.event': { sw: 'Taarifa za sherehe', en: 'Event details' },
  'settings.family_title': { sw: 'Jina la familia (juu)', en: 'Family title (top line)' },
  'settings.couple_names': { sw: 'Majina ya maharusi', en: 'Couple names' },
  'settings.wedding_date': { sw: 'Tarehe ya harusi', en: 'Wedding date' },
  'settings.venue': { sw: 'Ukumbi', en: 'Venue' },
  'settings.operators': { sw: 'Wahariri', en: 'Operators' },
  'settings.add_operator': { sw: 'Mhariri mpya', en: 'New operator' },
  'settings.edit_operator': { sw: 'Hariri mhariri', en: 'Edit operator' },
  'settings.role': { sw: 'Nafasi', en: 'Role' },
  'settings.active': { sw: 'Anaweza kuhariri', en: 'Can edit' },
  'settings.inactive': { sw: 'Amezimwa', en: 'Switched off' },
  'settings.locked': { sw: 'Amefungiwa kwa muda', en: 'Temporarily locked' },
  'settings.new_pin': { sw: 'PIN mpya (tarakimu 4)', en: 'New PIN (4 digits)' },
  'settings.pin_hint_new': { sw: 'Mpe mhariri PIN hii kwa siri.', en: 'Give this PIN to the operator privately.' },
  'settings.pin_hint_edit': {
    sw: 'Acha wazi kubaki na PIN ya sasa. PIN mpya itafunga simu zake zote.',
    en: 'Leave empty to keep the current PIN. A new PIN locks all their phones.',
  },
  'settings.random_pin': { sw: 'Tengeneza PIN', en: 'Generate PIN' },
  'settings.you': { sw: 'Wewe', en: 'You' },
  'settings.activity': { sw: 'Kumbukumbu za mabadiliko', en: 'Activity log' },
  'settings.activity_empty': { sw: 'Hakuna mabadiliko bado.', en: 'No changes yet.' },
  'settings.restore': { sw: 'Rejesha', en: 'Restore' },
  'settings.restored': { sw: 'Imerejeshwa', en: 'Restored' },
  'settings.operator_view': {
    sw: 'Msimamizi ndiye anayesimamia taarifa za sherehe na wahariri.',
    en: 'The admin manages event details and operators.',
  },
  'settings.install': { sw: 'Weka kwenye simu', en: 'Install on your phone' },
  'settings.install_body': {
    sw: 'Fungua kiungo hiki kwenye kivinjari cha simu, kisha chagua "Add to Home Screen".',
    en: 'Open this link in your phone browser, then choose "Add to Home Screen".',
  },
  'settings.language': { sw: 'Lugha', en: 'Language' },

  'act.create': { sw: 'aliongeza', en: 'added' },
  'act.update': { sw: 'alibadilisha', en: 'changed' },
  'act.delete': { sw: 'alifuta', en: 'deleted' },
  'act.restore': { sw: 'alirejesha', en: 'restored' },
  'act.pin_reset': { sw: 'alibadilisha PIN ya', en: 'reset the PIN of' },
  'act.purge': { sw: 'aliondoa kabisa', en: 'removed' },
  'ent.contributors': { sw: 'mchangiaji', en: 'contributor' },
  'ent.payments': { sw: 'malipo', en: 'payment' },
  'ent.budget_categories': { sw: 'kundi la bajeti', en: 'budget category' },
  'ent.expenses': { sw: 'matumizi', en: 'expense' },
  'ent.notices': { sw: 'tangazo', en: 'notice' },
  'ent.tasks': { sw: 'kazi', en: 'task' },
  'ent.guests': { sw: 'mgeni', en: 'guest' },
  'ent.operators': { sw: 'mhariri', en: 'operator' },
  'ent.event_settings': { sw: 'taarifa za sherehe', en: 'event details' },
  'act.someone': { sw: 'Mtu', en: 'Someone' },

  // WhatsApp messages
  'wa.summary_title': { sw: 'Muhtasari wa maandalizi', en: 'Planning summary' },
  'wa.days': { sw: 'Siku zilizobaki: {n}', en: 'Days to go: {n}' },
  'wa.balance': {
    sw: 'Habari {name}, asante kwa mchango wako kwa harusi ya {couple}.\nAhadi: {pledged}\nUmelipa: {received}\nSalio: {balance}\nMungu akubariki.',
    en: 'Hello {name}, thank you for your support for the wedding of {couple}.\nPledged: {pledged}\nPaid: {received}\nBalance: {balance}\nGod bless you.',
  },
  'wa.thanks': {
    sw: 'Habari {name}, tumepokea jumla ya {received} kwa harusi ya {couple}. Asante sana, Mungu akubariki.',
    en: 'Hello {name}, we have received {received} in total for the wedding of {couple}. Thank you very much, God bless you.',
  },
} satisfies Record<string, Record<Lang, string>>;

export type TKey = keyof typeof dict;

export function translate(lang: Lang, key: TKey, vars?: Record<string, string | number>): string {
  let s: string = dict[key][lang];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  }
  return s;
}

/** Server error code ("required:name", "not_found") to a translation key. */
export function errorKey(code: string): TKey {
  const base = code.split(':')[0];
  const known: Record<string, TKey> = {
    offline: 'status.not_saved',
    not_authorized: 'err.not_authorized',
    admin_only: 'err.admin_only',
    not_found: 'err.not_found',
    required: 'err.required',
    too_long: 'err.too_long',
    invalid_amount: 'err.invalid_amount',
    invalid_date: 'err.invalid_date',
    invalid_pin: 'err.invalid_pin',
    invalid_phone: 'err.invalid_phone',
    phone_taken: 'err.phone_taken',
    last_admin: 'err.last_admin',
    category_has_expenses: 'err.category_has_expenses',
    not_deleted: 'err.not_deleted',
  };
  return known[base] ?? 'err.unknown';
}
