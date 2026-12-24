import { Column, Entity, PrimaryColumn } from 'typeorm';

/** The code emailed to someone who is signing up. */
@Entity('email_codes')
export class EmailCode {
  @PrimaryColumn({ type: 'varchar', length: 255 })
  email: string;

  @Column({ type: 'varchar', length: 64 })
  codeHash: string;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'datetime' })
  expiresAt: Date;

  /** Set once the right code was entered. The browser that entered it holds the token. */
  @Column({ type: 'varchar', length: 64, nullable: true })
  verifiedTokenHash: string | null;
}
