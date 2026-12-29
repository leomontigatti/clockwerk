CREATE TABLE `ban_risk_acceptance` (
	`id` integer PRIMARY KEY NOT NULL,
	`accepted_by` text NOT NULL,
	`accepted_at` integer NOT NULL,
	FOREIGN KEY (`accepted_by`) REFERENCES `member`(`user_id`) ON UPDATE no action ON DELETE no action
);
