import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');

describe('Firestore Security Rules Structural Audit', () => {
  it('enforces global default-deny safety net at the top of the ruleset', () => {
    expect(rulesText).toMatch(/match\s+\/\{document=\*\*\}\s*\{\s*allow read,\s*write:\s*if false;/);
  });

  it('requires verified email authentication for all write mutations', () => {
    expect(rulesText).toContain('function isVerifiedUser()');
    expect(rulesText).toContain('request.auth.token.email_verified == true');
    expect(rulesText).toMatch(/allow create:\s*if isVerifiedUser\(\)/);
    expect(rulesText).toMatch(/allow update:\s*if isVerifiedUser\(\)/);
    expect(rulesText).toMatch(/allow delete:\s*if isVerifiedUser\(\)/);
  });

  it('enforces user ownership on events, subcollections, savedItems, and notifications', () => {
    expect(rulesText).toContain('function isEventOwner(eventId)');
    expect(rulesText).toContain('get(/databases/$(database)/documents/events/$(eventId)).data.ownerId == request.auth.uid');
    expect(rulesText).toContain('allow list: if isSignedIn() && existing().ownerId == request.auth.uid');
  });

  it('enforces server-time immutable timestamps and strict schema key allowlists', () => {
    expect(rulesText).toContain('data.createdAt == request.time && data.updatedAt == request.time');
    expect(rulesText).toContain('data.createdAt == existing().createdAt && data.updatedAt == request.time');

    const collections = [
      'users/{userId}',
      'events/{eventId}',
      'plans/{planId}',
      'venues/{venueId}',
      'catering/{cateringId}',
      'budgetItems/{itemId}',
      'scheduleItems/{itemId}',
      'tasks/{taskId}',
      'risks/{riskId}',
      'researchSources/{sourceId}',
      'weatherSnapshots/{snapshotId}',
      'agentRuns/{runId}',
      'assistantMessages/{messageId}',
      'savedItems/{savedId}',
      'notifications/{notificationId}',
      'publicEvents/{eventId}',
      'registrations/{registrationId}',
      'registrationLocks/{lockId}',
    ];

    for (const col of collections) {
      expect(rulesText).toContain(`match /${col}`);
    }

    expect(rulesText.match(/keys\(\)\.hasAll/g)?.length).toBeGreaterThanOrEqual(17);
    expect(rulesText.match(/keys\(\)\.hasOnly/g)?.length).toBeGreaterThanOrEqual(17);
  });
});
