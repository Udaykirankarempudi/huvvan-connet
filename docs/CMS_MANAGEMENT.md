# HUVVAN CONNECT — CMS Management

- Draft (`key: 'draft'`) and published (`key: 'published'`) website settings are stored separately in `websiteSettings`.
- Public visitors receive published records only (`api.cms.getPublishedWebsite`).
- External URLs are validated with `isSafeCmsUrl` (`http:`, `https:`, `/`, `#` allowed; `javascript:` and `data:` rejected).
- CMS publishing writes an audit log entry (`CMS_PUBLISHED`).
