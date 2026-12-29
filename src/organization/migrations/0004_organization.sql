CREATE TABLE `lead` (
	`id` text PRIMARY KEY NOT NULL,
	`wanted` text NOT NULL,
	`status` text NOT NULL,
	`customer_id` text,
	`conversation_id` text,
	`quoted_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`conversation_id`) REFERENCES `conversation`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `lead_customer` ON `lead` (`customer_id`);--> statement-breakpoint
CREATE INDEX `lead_conversation` ON `lead` (`conversation_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `lead_open` ON `lead` (`conversation_id`) WHERE "lead"."status" not in ('won', 'lost');--> statement-breakpoint
CREATE TABLE `lead_move` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lead_id` text NOT NULL,
	`from_status` text,
	`to_status` text NOT NULL,
	`at` integer NOT NULL,
	`mover` text NOT NULL,
	`member_id` text,
	`cause` text NOT NULL,
	`quote_id` text,
	`quoted_at` integer,
	`undoes` integer,
	FOREIGN KEY (`lead_id`) REFERENCES `lead`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`member_id`) REFERENCES `member`(`user_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`quote_id`) REFERENCES `quote`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "lead_move_member" CHECK("lead_move"."mover" <> 'member' or "lead_move"."member_id" is not null)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lead_move_undoes_unique` ON `lead_move` (`undoes`);--> statement-breakpoint
CREATE INDEX `lead_move_lead` ON `lead_move` (`lead_id`,`id`);--> statement-breakpoint
CREATE INDEX `lead_move_quote` ON `lead_move` (`quote_id`);--> statement-breakpoint
ALTER TABLE `organization` ADD `silence_days` integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE `quote` ADD `lead_id` text REFERENCES lead(id);--> statement-breakpoint
CREATE INDEX `quote_lead` ON `quote` (`lead_id`);