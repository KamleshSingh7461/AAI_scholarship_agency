/**
 * Agreement texts, seeded as version 1 when no template exists for a type. Admins can publish new versions in
 * Settings → Agreement templates (each edit creates a new immutable version). Have counsel approve the final text.
 *
 * Markup: "# " title · "### " centred line under the title · "## " clause heading · "- " bullet ·
 * "1.1 " numbered sub-clause · "(a) " lettered item · blank line = new paragraph. {{field}} = merge field.
 * The execution page (signature blocks) is appended automatically.
 */
export const DEFAULT_TEMPLATES: Record<string, { title: string; body: string }> = {
  SCHOLARSHIP_AWARD: {
    title: 'Scholarship Award Agreement',
    body: `# Scholarship Award Agreement

### Award No. {{awardNo}} · Dated {{date}}

This Scholarship Award Agreement (the "Agreement") is made on {{date}}

BETWEEN

{{companyName}}, {{companyDescription}} (the "Company", which expression shall include its successors and permitted assigns), of the FIRST PART;

AND

{{athleteParty}} (the "Athlete"){{guardianClause}}, of the SECOND PART.

The Company and the Athlete are each a "Party" and together the "Parties".

## Recitals
(A) {{universityName}} (the "University") has granted the Company the right to nominate student-athletes for athletic scholarships at the University.

(B) The Athlete applied for the programme "{{programName}}", and the University has approved the Athlete for the scholarship described in this Agreement.

(C) The Parties wish to record the terms on which the scholarship is awarded and maintained.

NOW, THEREFORE, the Parties agree as follows:

## 1. Award of scholarship
1.1 Subject to the terms of this Agreement, the Company awards the Athlete a scholarship at the University under the programme "{{programName}}" (the "Scholarship") for {{durationYears}} academic years, commencing in academic year {{academicYear}}.

1.2 The benefits of the Scholarship for each academic year are:
- Tuition: {{tuitionPerYear}}
- Accommodation: {{roomPerYear}}
- Food: {{foodPerYear}}
- Other benefits: {{otherPerYear}}
- Total value per academic year: {{annualValue}}

1.3 The total value of the Scholarship over its full term is {{totalValue}}.

1.4 Benefits are delivered in kind by waiver or payment to the University, or as stated in the programme terms. No part of the Scholarship is payable to the Athlete in cash.

## 2. Conditions of the award
2.1 The Scholarship is subject to (a) the University's admission and enrolment of the Athlete, and (b) the Athlete's continued compliance with the University's academic, disciplinary, scholarship and athletic eligibility rules.

2.2 The University retains its absolute right to accept or reject any candidate and to withdraw its approval in accordance with its rules.

2.3 The Scholarship becomes active only when (a) this Agreement and the Athlete Representation Agreement have been executed, and (b) the service fee under the Athlete Representation Agreement has been paid or waived in writing by the Company.

## 3. Annual renewal
3.1 The Scholarship is granted one academic year at a time. Before the start of each subsequent academic year, the Athlete shall complete the annual registration on the Company's portal (confirming enrolment and continued eligibility) and execute the renewal of this Agreement.

3.2 If the renewal is not completed within the grace period notified on the portal, the Scholarship shall be suspended for that academic year and may be withdrawn under clause 5.

## 4. Obligations of the Athlete
The Athlete shall:

(a) remain enrolled at the University and maintain the academic standing it requires;

(b) participate in the University's athletic programme in {{sport}} as reasonably required by the University;

(c) keep their contact details, including mobile and WhatsApp number, current on the portal; and

(d) provide true, complete and current information and documents to the Company and the University.

## 5. Suspension and withdrawal
5.1 The Company may suspend or withdraw the Scholarship by written notice if the Athlete (a) fails to complete an annual renewal, (b) ceases to be enrolled at the University, (c) breaches the University's rules or this Agreement, or (d) has provided false or misleading information; or if the University withdraws its approval.

5.2 Benefits already delivered for completed periods shall not be recovered from the Athlete, except in the case of fraud or misrepresentation.

## 6. General
6.1 The Scholarship is personal to the Athlete and may not be transferred, assigned or exchanged for cash.

6.2 The Athlete consents to the Company and the University processing the Athlete's personal data for administering the Scholarship, in accordance with the Digital Personal Data Protection Act, 2023 and other applicable law.

6.3 This Agreement, together with the Athlete Representation Agreement and the programme terms published on the portal, is the entire agreement between the Parties on its subject matter.

6.4 This Agreement may be executed electronically. An electronic signature, together with its audit record, is as valid and binding as a handwritten signature under the Information Technology Act, 2000.

## 7. Governing law and dispute resolution
7.1 This Agreement is governed by the laws of India.

7.2 Any dispute shall first be referred to good-faith discussion between the Parties. If not resolved within thirty (30) days, it shall be finally resolved by arbitration by a sole arbitrator under the Arbitration and Conciliation Act, 1996. The seat and venue of arbitration shall be Mumbai, Maharashtra and the language English. Subject to the foregoing, the courts at Mumbai shall have exclusive jurisdiction.

IN WITNESS WHEREOF, the Parties have executed this Agreement on the date first written above.`,
  },

  AGENCY: {
    title: 'Athlete Representation Agreement',
    body: `# Athlete Representation Agreement

### Reference {{awardNo}} · Dated {{date}}

This Athlete Representation Agreement (the "Agreement") is made on {{date}}

BETWEEN

{{companyName}}, {{companyDescription}} (the "Company", which expression shall include its successors and permitted assigns), of the FIRST PART;

AND

{{athleteParty}} (the "Athlete"){{guardianClause}}, of the SECOND PART.

## Recitals
(A) The Company presents student-athletes to partner universities for athletic scholarships and administers those scholarships.

(B) Before applying, the Athlete accepted the Company's fee terms. {{universityName}} (the "University") has approved the Athlete for the scholarship under the programme "{{programName}}", Award No. {{awardNo}} (the "Scholarship").

NOW, THEREFORE, the Parties agree as follows:

## 1. Appointment
1.1 The Athlete appoints the Company as the Athlete's representative for the Scholarship and for matters directly connected with it, for the full term of the Scholarship of {{durationYears}} academic years.

1.2 The Athlete shall not appoint any other agent or representative for the Scholarship during the term of this Agreement.

## 2. Services
The Company shall:

(a) represent the Athlete in matters concerning the Scholarship with the University;

(b) administer the Scholarship, including the annual renewals and related documentation; and

(c) guide the Athlete on eligibility, documentation and compliance with the University's requirements.

## 3. Service fee
3.1 In consideration of the services, the Athlete shall pay the Company a fee equal to {{agencyFeePct}}% of the total value of the Scholarship over its full term, being {{agencyFeeAmount}} on a total Scholarship value of {{totalValue}}{{agencyFeeTaxClause}} (the "Service Fee").

3.2 The Company Fee is payable in a single payment following the University's approval of the Scholarship, through the Company's portal or as otherwise agreed in writing.

3.3 The Scholarship shall be activated only after the Company Fee has been paid or waived in writing by the Company.

3.4 No further service fee is payable for the annual renewals of the Scholarship.

## 4. No guarantee
The Athlete acknowledges that admission and the award or continuation of any scholarship are decided solely by the University. The Company does not guarantee any outcome beyond the performance of its services.

## 5. Term and termination
5.1 This Agreement commences on execution and continues for the term of the Scholarship.

5.2 If the Scholarship is suspended or withdrawn, the Company's services end for the affected period. Termination does not affect any Service Fee that has already fallen due.

## 6. Undertakings of the Athlete
The Athlete shall provide accurate information and promptly inform the Company of any change in enrolment, eligibility, injury, or contact details.

## 7. Confidentiality and data protection
7.1 Each Party shall keep the other Party's confidential information confidential, except as required by law or for the purposes of this Agreement.

7.2 The Athlete consents to the Company processing the Athlete's personal data for the purposes of this Agreement, in accordance with the Digital Personal Data Protection Act, 2023 and other applicable law.

## 8. General
8.1 This Agreement may be executed electronically. An electronic signature, together with its audit record, is as valid and binding as a handwritten signature under the Information Technology Act, 2000.

8.2 This Agreement, together with the fee terms accepted by the Athlete at the time of application, is the entire agreement between the Parties on its subject matter.

## 9. Governing law and dispute resolution
9.1 This Agreement is governed by the laws of India.

9.2 Any dispute shall first be referred to good-faith discussion between the Parties. If not resolved within thirty (30) days, it shall be finally resolved by arbitration by a sole arbitrator under the Arbitration and Conciliation Act, 1996. The seat and venue of arbitration shall be Mumbai, Maharashtra and the language English. Subject to the foregoing, the courts at Mumbai shall have exclusive jurisdiction.

IN WITNESS WHEREOF, the Parties have executed this Agreement on the date first written above.`,
  },

  SCHOLARSHIP_RENEWAL: {
    title: 'Scholarship Renewal — Year {{yearNumber}}',
    body: `# Scholarship Renewal — Year {{yearNumber}}

### Award No. {{awardNo}} · Academic year {{academicYear}} · Dated {{date}}

This renewal is made under the Scholarship Award Agreement for Award No. {{awardNo}} between {{companyName}}, {{companyDescription}} (the "Company"), and {{athleteParty}} (the "Athlete"){{guardianClause}}.

## 1. Confirmation by the Athlete
The Athlete confirms that:

(a) the Athlete is enrolled at {{universityName}} for academic year {{academicYear}} ({{periodStart}} to {{periodEnd}});

(b) the Athlete continues to comply with the University's academic, disciplinary, scholarship and athletic rules; and

(c) the information provided in the annual registration is true and complete.

## 2. Renewal
The Scholarship is renewed for Year {{yearNumber}} of {{durationYears}}, on the terms of the Scholarship Award Agreement, with benefits for this academic year of {{annualValue}}.

IN WITNESS WHEREOF, the Athlete has executed this renewal on the date written above.`,
  },

  AGENCY_RENEWAL: {
    title: 'Representation Agreement Renewal — Year {{yearNumber}}',
    body: `# Representation Agreement Renewal — Year {{yearNumber}}

### Reference {{awardNo}} · Academic year {{academicYear}} · Dated {{date}}

This renewal is made under the Athlete Representation Agreement for Award No. {{awardNo}} between {{companyName}}, {{companyDescription}} (the "Company"), and {{athleteParty}} (the "Athlete"){{guardianClause}}.

The Athlete confirms the continuation of the Athlete Representation Agreement for Year {{yearNumber}} of the scholarship at {{universityName}}, on the same terms. No further service fee is payable for this renewal.

IN WITNESS WHEREOF, the Athlete has executed this renewal on the date written above.`,
  },
};
