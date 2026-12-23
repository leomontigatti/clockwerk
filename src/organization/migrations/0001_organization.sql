CREATE TABLE `grimstroke_pairing` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pairing_code` (
	`code` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`wrong_guesses` integer DEFAULT 0 NOT NULL
);
