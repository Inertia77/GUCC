# AURA Discovery capture

Initial implementation deliberately keeps account-scoped drafts in localStorage on the current device. It does not pretend to be cloud synchronization, and does not use project rows as notes. One text field, explicit save, explicit delete, and prefill of the existing unified project creation dialog. Conversion does not create or delete a project automatically. No production database writes or schema changes. Cloud persistence requires a separate owner-scoped backend design and validation.
