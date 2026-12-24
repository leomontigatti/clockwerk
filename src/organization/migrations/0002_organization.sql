CREATE TABLE `contact_alias` (
	`contact_id` text PRIMARY KEY NOT NULL,
	`conversation_id` text NOT NULL,
	FOREIGN KEY (`conversation_id`) REFERENCES `conversation`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `contact_alias_conversation` ON `contact_alias` (`conversation_id`);--> statement-breakpoint
CREATE TABLE `conversation` (
	`id` text PRIMARY KEY NOT NULL,
	`contact_id` text NOT NULL,
	`phone` text,
	`name` text,
	`linked_phone` text,
	`visibility` text DEFAULT 'active' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `conversation_contact_id_unique` ON `conversation` (`contact_id`);--> statement-breakpoint
CREATE TABLE `last_handover` (
	`id` integer PRIMARY KEY NOT NULL,
	`hashes` text NOT NULL,
	`awaited` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `media` (
	`id` text PRIMARY KEY NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`state` text DEFAULT 'awaited' NOT NULL,
	`reason` text
);
--> statement-breakpoint
CREATE TABLE `message` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`conversation_id` text NOT NULL,
	`from_me` integer NOT NULL,
	`message_id` text NOT NULL,
	`at` integer NOT NULL,
	`sort_at` integer NOT NULL,
	`history` integer DEFAULT false NOT NULL,
	`kind` text,
	`text` text,
	`truncated` integer DEFAULT false NOT NULL,
	`file_name` text,
	`seconds` integer,
	`reason` text,
	`media_id` text,
	`edited_text` text,
	`edited_truncated` integer DEFAULT false NOT NULL,
	`edited_at` integer,
	`deleted_at` integer,
	`their_reaction` text,
	`their_reaction_at` integer,
	`our_reaction` text,
	`our_reaction_at` integer,
	`status` text,
	`error` text,
	`sent_by` text,
	`reply_id` text,
	`seen_at` integer,
	`receipt_pending` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`conversation_id`) REFERENCES `conversation`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`sent_by`) REFERENCES `member`(`user_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `message_reply_id_unique` ON `message` (`reply_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `message_identity` ON `message` (`conversation_id`,`from_me`,`message_id`);--> statement-breakpoint
CREATE INDEX `message_order` ON `message` (`conversation_id`,`sort_at`,`id`);--> statement-breakpoint
CREATE INDEX `message_unread` ON `message` (`conversation_id`) WHERE "message"."from_me" = 0 and "message"."history" = 0 and "message"."kind" is not null and "message"."seen_at" is null;--> statement-breakpoint
CREATE INDEX `message_waiting` ON `message` (`id`) WHERE "message"."status" = 'waiting';--> statement-breakpoint
CREATE INDEX `message_receipt_pending` ON `message` (`id`) WHERE "message"."receipt_pending" = 1;--> statement-breakpoint
CREATE TABLE `send_attempt` (
	`message_id` integer PRIMARY KEY NOT NULL,
	`link_id` text NOT NULL,
	`contact_id` text NOT NULL,
	`repeated` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`message_id`) REFERENCES `message`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `set_aside_item` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `whatsapp_link` (
	`id` integer PRIMARY KEY NOT NULL,
	`state` text NOT NULL,
	`reason` text,
	`link_id` text,
	`receive` integer,
	`phone` text,
	`history_progress` integer
);
