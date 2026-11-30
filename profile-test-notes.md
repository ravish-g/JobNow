# JobNow test report | Profile, resume and applications

Meera is a fictional first-year student looking for an internship. The Campus Coding Club account posts the opening and reviews her application. Separate browser sessions keep the student and club signed in independently.

## Run details

- Run date (India): 30/11/2026
- Tested by: Codex using automated browser interactions.
- Browser: Microsoft Edge 158.0.4370.45.
- Setup: An isolated local copy of JobNow with fictional accounts.
- Outcome: 10 of 10 checks passed.

## Test cases

### 1. Publish a campus opening

- **Try it.** As the club account, post Campus Web Intern for Campus Coding Club in Phagwara. Choose Engineering and Internship.
- **Expected.** The club can find the role under My listings and a student can see it on the board.
- **Observed in Edge.** The same title appeared in the club profile and on the student’s job board.
- **Result.** Pass

### 2. Save education, skills and a PDF

- **Try it.** As Meera, edit the profile, enter B.Tech CSE, list HTML and CSS, and attach a one-page sample resume. Save and refresh.
- **Expected.** The profile details and the original PDF remain available.
- **Observed in Edge.** Education, experience and skills survived the refresh. The resume link returned a byte-for-byte match for the sample PDF.
- **Result.** Pass

### 3. Bookmark before applying

- **Try it.** On the board, save the internship and reopen the student profile.
- **Expected.** The role appears under Saved jobs.
- **Observed in Edge.** Campus Web Intern appeared in Saved jobs with a View opening link.
- **Result.** Pass

### 4. Apply from the saved opening

- **Try it.** Follow View opening and press Apply. Return to Applied jobs.
- **Expected.** The student sees one application marked Applied.
- **Observed in Edge.** One row showed Campus Web Intern with the Applied status.
- **Result.** Pass

### 5. Review the submitted resume

- **Try it.** As the club, choose View applicants and open the student’s resume link.
- **Expected.** The listing owner sees the correct applicant and PDF.
- **Observed in Edge.** Meera appeared in the review window. Her link returned the exact file she uploaded.
- **Result.** Pass

### 6. Change the status to Shortlisted

- **Try it.** In the club review window, select Shortlisted, update the status, and refresh Meera’s profile.
- **Expected.** The new decision appears beside the student’s application.
- **Observed in Edge.** Meera’s Applied jobs row displayed Shortlisted after refresh.
- **Result.** Pass

### 7. Change the status to Rejected

- **Try it.** In the club review window, select Rejected, update the status, and refresh Meera’s profile.
- **Expected.** The new decision appears beside the student’s application.
- **Observed in Edge.** Meera’s Applied jobs row displayed Rejected after refresh.
- **Result.** Pass

### 8. Remove a bookmark

- **Try it.** Click Remove in Saved jobs while the application is still listed.
- **Expected.** Removing a bookmark leaves the application in place.
- **Observed in Edge.** The saved title disappeared. The application was still visible.
- **Result.** Pass

### 9. Cancel withdrawal

- **Try it.** Press Withdraw application and cancel the confirmation.
- **Expected.** The application remains on the student profile.
- **Observed in Edge.** After cancelling and refreshing, the internship still appeared under Applied jobs.
- **Result.** Pass

### 10. Confirm withdrawal

- **Try it.** Press Withdraw application again, confirm, and reopen View applicants as the club.
- **Expected.** The application disappears for both accounts.
- **Observed in Edge.** Meera’s applied list had no job rows. The club saw “No applications yet.”
- **Result.** Pass

## Repeating the classroom demo

1. Open JobNow in a normal window for the club and an InPrivate window for the student.
2. Use a PDF containing only fictional details. Publish a job with a title you can recognise.
3. Apply as the student and switch windows to update the decision as the club.
4. Refresh the student profile to see the decision. Demonstrate withdrawal last because it removes the application.
