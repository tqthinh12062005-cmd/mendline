# Pilot design for a distributor

An order operations team receives recurring files from several suppliers. A renamed price column, a decimal convention change or a duplicate line can require manual review before the ERP import. Mendline can sit between the inbound folder and staging, using the command-line gate. No production deployment at a customer is claimed.

## What to measure

Run in shadow mode against a small set of previously reviewed supplier batches. Keep them on the operator's infrastructure. Two reviewers should settle the intended date convention, identity key, currency, unit price and expected disposition before the model sees each new file. Hold out whole suppliers and later delivery dates.

| Metric | Definition |
| --- | --- |
| Wrong release | A released line whose key, date, price, currency or quantity differs from the reviewed source, or which should have been held |
| Coverage | Correctly accepted eligible lines divided by all eligible lines |
| Review cost | Observed operator minutes from intake to a reviewed release, including interventions |
| Recovery | Comparison of original and fault-injected outputs, excluding timing and trace metadata |

Compare with the current importer, an exact-header control and a maintained supplier dictionary. Keep a separate incident log for silent changes. Stop the pilot on a wrong release and return that supplier to review. Preserve original files, operator decisions and the manifest only under the relevant retention policy.

## Commercial hypothesis

A distributor may pay for a managed library of reviewed supplier policies, drift alerts and ERP staging adapters. The initial buyer is the operations lead responsible for order intake. Validate willingness to pay against measured labor savings and onboarding effort.

Monthly labor value = monthly batches × observed minutes saved per batch × loaded hourly cost ÷ 60. Subtract review, integration and support costs. No assumed labor rate, revenue or production accuracy is built into the evaluation.
