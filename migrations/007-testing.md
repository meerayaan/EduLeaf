# Community release checks

Apply 007_community.sql to the isolated preview database before testing. Verify preview DB binding and Turnstile hostname configuration. Do not use production data.

- Guest request: valid catalogue selection and CAPTCHA; private history persists in same browser.
- Duplicate pending request: only one database row.
- Other browser: cannot read guest history.
- Invalid course, missing CAPTCHA, wrong origin: rejected.
- Rate limit: sixth attempt in the same hour rejected.
- Admin: unauthenticated GET and POST rejected; authenticated list, filter, pagination, close and fulfill work.
- Issue cannot be fulfilled as a material request.
- Fulfilled request displays private status notice; this is not a push notification or proof a file exists.
- Account contribution history requires working student sign-in; verify isolation between accounts.
- Verify existing uploads, downloads, notifications and maintenance controls.
- Review retention and account deletion behavior before launch.
- Back up production, review migration and obtain protected approval before applying it.
