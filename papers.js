/* The course's papers, in the order of the semester: the plan the Pinboard follows, and the list on the staff
   Forms page. Staff can open or close a paper and change its due date there (GET /api/forms); applyForms() lays
   those settings over this plan. */
export const WEEK = {1:'2026-12-12',2:'2026-12-19',5:'2027-01-09',7:'2027-01-23',9:'2027-02-13',10:'2027-02-20',11:'2027-02-27',12:'2027-03-06',13:'2027-03-13',14:'2027-03-20',15:'2027-03-27'};
export const PAPERS = [
  {no:'W-1', title:'Workshop: From idea to a public page', who:'Your studio', due:WEEK[1], dueTxt:'In class, Sat 12 Dec', opens:WEEK[1], form:true, kind:'work', rule:'W-1', tpl:'W-1'},
  {no:'S-1', title:'Studio Registration', who:'Your studio', due:WEEK[1], dueTxt:'In class, Sat 12 Dec', opens:null, form:true, qr:true, kind:'register', tpl:'S-1', rule:'S-1'},
];
// Sprint 1 is three papers in a chain: `needs` is the paper a studio submits first (the server checks it too, see NEEDS in
// api/src/board.js), and with `needsApproval` staff must approve that paper too. `by` is the wording in front of the due date, for papers that are not due in class.
const SPRINT1 = [
  {no:'S1-A', title:'Sprint 1 Design and Analysis', due:'2026-12-25', by:'By'},
  {no:'S1-B', title:'Sprint 1 Project Update Appointment', due:'2027-01-05', by:'By', needs:'S1-A', needsApproval:true},
  {no:'S1-C', title:'Sprint 1 Presentation', due:'2027-01-08', by:'By 23:59,', needs:'S1-B', needsApproval:true},
].map(p => ({...p, who:'Your studio', dueTxt:`${p.by} ${short(p.due)}`, opens:WEEK[2], week:2, form:true, kind:'work', rule:p.no, tpl:p.no}));
[[1,2,5],[2,5,7],[3,7,9],[4,9,11],[5,11,13]].forEach(([n, a, b]) => {
  if (n === 1) return PAPERS.push(...SPRINT1);
  PAPERS.push({no:`R-${n}`, title:`Sprint ${n} Presentation`, who:'Your studio', due:WEEK[b], dueTxt:`In class, ${short(WEEK[b])}`, opens:WEEK[a], week:a});
});
PAPERS.push(
  ...[['F-1', 'Final Project Proposal', 10], ['F-2', 'Final Project Checkpoint 1', 12], ['F-3', 'Final Project Checkpoint 2', 14], ['F-4', 'Final Project Presentation', 15]]
    .map(([no, title, w]) => ({no, title, who:'Your studio', due:WEEK[w], dueTxt:`In class, ${short(WEEK[w])}`, opens:WEEK[9], week:9})));
// Studios may re-form at the start of every sprint (Sprint 4 starts with the Final Project): dissolve first (D-n), then register again (S-n).
[[1,2,'Sprint 1'],[2,5,'Sprint 2'],[3,7,'Sprint 3'],[4,9,'Sprint 4 and the Final Project'],[5,11,'Sprint 5']].forEach(([n, w, when]) => {
  PAPERS.push({no:`D-${n}`, title:'Studio Dissolution', who:'Your studio', due:WEEK[w], dueTxt:`Optional, in class, ${short(WEEK[w])}`, opens:WEEK[w], week:w, form:true, optional:true, kind:'dissolve', tpl:'D', rule:'D', when});
  PAPERS.push({no:`S-${n + 1}`, title:'Studio Registration', who:'Your new studio', due:WEEK[w], dueTxt:`Optional, in class, ${short(WEEK[w])}`, opens:WEEK[w], week:w, form:true, optional:true, kind:'register', tpl:'S-1', rule:'S-1', when});
});
export function short(d) { return new Date(d + 'T12:00').toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short'}); }

export const dueText = (p, due) => p.by ? `${p.by} ${short(due)}` : `${p.optional ? 'Optional, in class' : 'In class'}, ${short(due)}`;

/* Lay the staff settings over the plan: state ('auto', 'open', 'closed') and due dates. */
export function applyForms(papers, forms) {
  for (const p of papers) {
    const f = forms?.[p.no] || {};
    p.planDue ||= p.due; p.planDueTxt ||= p.dueTxt;
    p.state = f.state || 'auto';
    p.due = f.due || p.planDue;
    p.dueTxt = f.dueTxt || (f.due ? dueText(p, f.due) : p.planDueTxt);
  }
  return papers;
}
