# 🔒 SECURITY CHECKLIST - PRE-DEPLOYMENT

**Project:** VMPS School ERP v5.0  
**Use this checklist before deploying to production**

---

## ✅ AUTHENTICATION & AUTHORIZATION

### Password Security
- [ ] Password complexity requirements enforced (8+ chars, uppercase, lowercase, number, special)
- [ ] Brute force protection active (5 attempts = 15min lockout)
- [ ] Password change forces session invalidation
- [ ] Default passwords changed for all seed accounts
- [ ] Password reset requires admin approval
- [ ] No passwords stored in plaintext
- [ ] Password hashing uses secure algorithm

### Session Management
- [ ] Session tokens are cryptographically random (UUID)
- [ ] Role-based session timeouts configured:
  - Admin: 4 hours
  - Principal: 4 hours
  - Accountant: 4 hours
  - Teacher: 8 hours
  - Parent: Persistent
  - Student: Persistent
- [ ] Session validation on every API call
- [ ] Logout clears all session data
- [ ] No session fixation vulnerabilities

### Role-Based Access Control (RBAC)
- [ ] Admin: Full access verified
- [ ] Principal: Cannot modify fees
- [ ] Accountant: Fee access only
- [ ] Teacher: Class-filtered access only
- [ ] Parent: Own child data only (IDOR protected)
- [ ] Student: Own data only (IDOR protected)
- [ ] All endpoints have role checks
- [ ] Direct URL access blocked for unauthorized roles

---

## 🛡️ INPUT VALIDATION

### Student Management
- [ ] Admission number uniqueness enforced
- [ ] Email format validated
- [ ] Phone number format validated (10 digits)
- [ ] XSS prevention (HTML tags stripped)
- [ ] SQL injection safe (N/A for Sheets, but verified)
- [ ] File upload size limits enforced
- [ ] File type validation (images only)

### Fee Management
- [ ] Amount must be positive
- [ ] Amount maximum limit enforced (₹10 lakhs)
- [ ] Receipt number auto-generated (no manual input)
- [ ] Payment mode validated
- [ ] Duplicate payment prevention (idempotency)

### Exam Management
- [ ] Marks <= maxMarks validation
- [ ] Grade calculation verified
- [ ] Result publication flag enforced

---

## 🔐 DATA PROTECTION

### Sensitive Data
- [ ] Passwords never logged
- [ ] Passwords never sent in email (plaintext)
- [ ] PII access logged in audit trail
- [ ] Student photos stored securely
- [ ] Financial data access restricted

### IDOR Protection
- [ ] `assertParentOwns()` used in all student endpoints
- [ ] Teacher class filter applied in search
- [ ] Attendance access verified
- [ ] Marks access verified
- [ ] Fee ledger access verified

### Data Integrity
- [ ] Soft delete implemented (no hard deletes)
- [ ] Audit trail for all CUD operations
- [ ] Backup schedule configured (daily)
- [ ] Backup retention policy set (30 days)

---

## 🚀 DEPLOYMENT SECURITY

### Environment Configuration
- [ ] `.env.production` configured (not committed to Git)
- [ ] `VITE_GAS_URL` set to production GAS deployment
- [ ] `VITE_LICENSE_URL` set to production license server
- [ ] `VITE_ENABLE_MOCK_DATA` set to `false`
- [ ] `VITE_ENABLE_DEBUG` set to `false`
- [ ] API_SECRET configured in GAS Script Properties
- [ ] SETUP_DONE flag set to prevent re-initialization

### Google Apps Script
- [ ] Deployed as Web App
- [ ] Execute as: Me (your account)
- [ ] Who has access: Anyone (or your domain)
- [ ] Version deployed (not draft)
- [ ] Execution logs monitored
- [ ] Quota limits checked (20,000 calls/day)

### License Server
- [ ] Deployed separately from main backend
- [ ] Google Sheet ID configured
- [ ] License sheet populated with valid licenses
- [ ] Module permissions configured
- [ ] Feature flags set correctly

---

## 📊 MONITORING & LOGGING

### Audit Logging
- [ ] All login attempts logged
- [ ] All fee collections logged
- [ ] All student modifications logged
- [ ] All admin actions logged
- [ ] Audit log retention: 1 year minimum

### Error Handling
- [ ] No sensitive data in error messages
- [ ] Generic error messages for users
- [ ] Detailed errors logged server-side
- [ ] Error monitoring configured

### Performance Monitoring
- [ ] API response times tracked
- [ ] Database query performance monitored
- [ ] Memory usage tracked
- [ ] Quota usage monitored

---

## 🧪 TESTING VERIFICATION

### Security Testing
- [ ] Penetration testing completed
- [ ] OWASP Top 10 vulnerabilities checked
- [ ] Authentication bypass attempts failed
- [ ] Authorization bypass attempts failed
- [ ] XSS attacks prevented
- [ ] CSRF protection verified (if applicable)

### Functional Testing
- [ ] All modules tested
- [ ] All user roles tested
- [ ] Edge cases tested
- [ ] Error scenarios tested
- [ ] Mobile responsiveness tested

### Performance Testing
- [ ] Load testing: 100 concurrent users
- [ ] Response time: < 2 seconds average
- [ ] Memory leaks: None detected
- [ ] Bundle size: < 1MB

---

## 📋 COMPLIANCE

### Data Privacy
- [ ] GDPR compliance reviewed (if applicable)
- [ ] Data retention policy documented
- [ ] User consent mechanisms in place
- [ ] Data export functionality available
- [ ] Data deletion functionality available

### School Regulations
- [ ] Meets school board requirements
- [ ] Student data protection compliant
- [ ] Financial record keeping compliant
- [ ] Exam result security compliant

---

## 🔧 INFRASTRUCTURE

### Backup & Recovery
- [ ] Daily backups scheduled
- [ ] Backup restoration tested
- [ ] Disaster recovery plan documented
- [ ] RTO (Recovery Time Objective): < 4 hours
- [ ] RPO (Recovery Point Objective): < 24 hours

### Scalability
- [ ] Tested with 5000 students
- [ ] Tested with 500 teachers
- [ ] Tested with 50,000 transactions
- [ ] Performance acceptable at scale

---

## 📞 INCIDENT RESPONSE

### Preparation
- [ ] Incident response plan documented
- [ ] Security contact designated
- [ ] Escalation procedures defined
- [ ] Communication templates prepared

### Detection
- [ ] Monitoring alerts configured
- [ ] Anomaly detection enabled
- [ ] Failed login alerts set up
- [ ] Unusual activity alerts configured

### Response
- [ ] Incident response team identified
- [ ] Rollback procedures documented
- [ ] Communication plan ready
- [ ] Post-incident review process defined

---

## ✅ FINAL SIGN-OFF

**Completed By:** ___________________  
**Date:** ___________________  
**Signature:** ___________________

**Reviewed By:** ___________________  
**Date:** ___________________  
**Signature:** ___________________

**Approved for Production:** ☐ YES  ☐ NO

**Notes:**

---

**If any item is unchecked, document the reason and mitigation plan below:**

---

**Version:** 1.0  
**Last Updated:** 2026-06-17
