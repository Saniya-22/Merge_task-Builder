/**
 * Seeded contract templates (read-only library). Keys are stored on `Contract.templateKey`.
 */
export type ContractTemplate = {
  key: string;
  title: string;
  description: string;
  body: string;
};

export const CONTRACT_TEMPLATES: readonly ContractTemplate[] = [
  {
    key: "distribution_msa_v1",
    title: "Master services — distribution (v1)",
    description: "Baseline MSA for promotional product distribution; edit before execution.",
    body: `## Master Services Agreement

**Parties.** This agreement is between the distributor ("Supplier") and the buyer ("Customer") identified in the proposal.

**Scope.** Supplier will source and deliver promotional products as described in the linked proposal and any written change orders.

**Pricing & payment.** Pricing follows the proposal unless otherwise agreed in writing. Payment terms: Net 30 from invoice date unless stated otherwise.

**Warranties.** Supplier warrants goods will match approved proofs and conform to agreed specifications. EXCEPT AS STATED, SUPPLIER DISCLAIMS IMPLIED WARRANTIES TO THE MAXIMUM EXTENT PERMITTED BY LAW.

**Limitation of liability.** Neither party is liable for indirect or consequential damages. Each party's aggregate liability under this agreement is limited to fees paid in the twelve (12) months preceding the claim.

**Term & termination.** Either party may terminate for material breach not cured within thirty (30) days of notice.

**Governing law.** [Jurisdiction to be filled by legal.]`,
  },
  {
    key: "nda_mutual_short",
    title: "Mutual NDA (short form)",
    description: "Lightweight mutual confidentiality for early-stage discussions.",
    body: `## Mutual Non-Disclosure Agreement

The parties may exchange confidential information ("Information") in connection with a potential business relationship.

Each party will (a) use Information only for evaluation, (b) not disclose to third parties except to advisors bound by confidentiality, and (c) protect Information using reasonable care.

Information does not include data that is public, independently developed, or rightfully received without restriction.

Obligations survive three (3) years from disclosure. Each party retains all rights to its Information.

This agreement is governed by [jurisdiction to be filled].`,
  },
  {
    key: "sow_services_v1",
    title: "Statement of work — creative & fulfillment",
    description: "SOW-style outline for creative, sampling, and fulfillment milestones.",
    body: `## Statement of Work

**Objectives.** Deliver branded merchandise and related services per the proposal timeline and quantities.

**Deliverables.** (1) Creative concepts and virtual proofs. (2) Pre-production samples as agreed. (3) Bulk production and ship-to locations listed in the proposal.

**Milestones.** Kickoff → proof approval → production start → ship window → delivery confirmation.

**Change control.** Scope or timeline changes require written approval from both parties.

**Acceptance.** Customer accepts deliverables within five (5) business days of delivery unless a defect is reported in writing.`,
  },
];
