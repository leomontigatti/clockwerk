CREATE TABLE `customer` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`email` text,
	`delivery_address` text,
	`legal_name` text,
	`tax_id` text,
	`iva_condition` text,
	`fiscal_address` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `customer_vehicle` (
	`customer_id` text NOT NULL,
	`vehicle_id` text NOT NULL,
	PRIMARY KEY(`customer_id`, `vehicle_id`),
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicle`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `customer_vehicle_vehicle` ON `customer_vehicle` (`vehicle_id`);--> statement-breakpoint
CREATE TABLE `quote` (
	`id` text PRIMARY KEY NOT NULL,
	`number` integer NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`customer_id` text,
	`conversation_id` text,
	`vehicle_id` text,
	`valid_days` integer DEFAULT 7 NOT NULL,
	`message_id` integer,
	`sent_at` integer,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`conversation_id`) REFERENCES `conversation`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicle`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`message_id`) REFERENCES `message`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `member`(`user_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "quote_recipient" CHECK("quote"."customer_id" is not null or "quote"."conversation_id" is not null)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quote_number_unique` ON `quote` (`number`);--> statement-breakpoint
CREATE INDEX `quote_customer` ON `quote` (`customer_id`);--> statement-breakpoint
CREATE INDEX `quote_conversation` ON `quote` (`conversation_id`);--> statement-breakpoint
CREATE INDEX `quote_vehicle` ON `quote` (`vehicle_id`);--> statement-breakpoint
CREATE INDEX `quote_message` ON `quote` (`message_id`);--> statement-breakpoint
CREATE TABLE `quote_line` (
	`quote_id` text NOT NULL,
	`position` integer NOT NULL,
	`description` text NOT NULL,
	`part_number` text,
	`quantity` integer NOT NULL,
	`unit_price` integer,
	PRIMARY KEY(`quote_id`, `position`),
	FOREIGN KEY (`quote_id`) REFERENCES `quote`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `vehicle` (
	`id` text PRIMARY KEY NOT NULL,
	`brand` text NOT NULL,
	`model` text NOT NULL,
	`year` integer,
	`vin` text,
	`licence_plate` text,
	`engine` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `conversation` ADD `customer_id` text REFERENCES customer(id);--> statement-breakpoint
CREATE INDEX `conversation_customer` ON `conversation` (`customer_id`);