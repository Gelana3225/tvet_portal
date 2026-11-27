<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (!Schema::hasColumn('users', 'phone')) {
                $table->string('phone', 25)->nullable()->after('email');
            }
            if (!Schema::hasColumn('users', 'phone_verified_at')) {
                $table->timestamp('phone_verified_at')->nullable()->after('email_verified_at');
            }
        });

        Schema::table('personal_access_tokens', function (Blueprint $table) {
            if (!Schema::hasColumn('personal_access_tokens', 'ip_address')) {
                $table->string('ip_address', 45)->nullable()->after('abilities');
            }
            if (!Schema::hasColumn('personal_access_tokens', 'user_agent')) {
                $table->text('user_agent')->nullable()->after('ip_address');
            }
            if (!Schema::hasColumn('personal_access_tokens', 'device_name')) {
                $table->string('device_name', 120)->nullable()->after('user_agent');
            }
            if (!Schema::hasColumn('personal_access_tokens', 'session_id')) {
                $table->string('session_id', 120)->nullable()->index()->after('device_name');
            }
        });

        if (!Schema::hasTable('verification_codes')) {
            Schema::create('verification_codes', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained()->onDelete('cascade');
                $table->string('type', 20); // 'email' | 'phone'
                $table->string('target', 255);
                $table->string('code_hash');
                $table->string('token_hash')->nullable();
                $table->unsignedTinyInteger('attempts')->default(0);
                $table->timestamp('expires_at');
                $table->timestamp('verified_at')->nullable();
                $table->timestamp('created_at')->nullable();

                $table->index(['user_id', 'type']);
                $table->index('expires_at');
            });
        }

        if (!Schema::hasTable('login_histories')) {
            Schema::create('login_histories', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->nullable()->constrained()->onDelete('cascade');
                $table->string('email');
                $table->string('status', 20); // 'success' | 'failed'
                $table->string('failure_reason', 255)->nullable();
                $table->string('ip_address', 45)->nullable();
                $table->text('user_agent')->nullable();
                $table->string('device_name', 120)->nullable();
                $table->string('browser', 80)->nullable();
                $table->string('platform', 80)->nullable();
                $table->unsignedBigInteger('token_id')->nullable()->index();
                $table->string('session_id', 120)->nullable();
                $table->boolean('remember_me')->default(false);
                $table->timestamp('logged_in_at');
                $table->timestamp('logged_out_at')->nullable();

                $table->index(['user_id', 'logged_in_at']);
                $table->index('email');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('login_histories');
        Schema::dropIfExists('verification_codes');

        Schema::table('personal_access_tokens', function (Blueprint $table) {
            $cols = array_filter(['ip_address', 'user_agent', 'device_name', 'session_id'], fn($c) => Schema::hasColumn('personal_access_tokens', $c));
            if ($cols) {
                $table->dropColumn($cols);
            }
        });

        Schema::table('users', function (Blueprint $table) {
            $cols = array_filter(['phone', 'phone_verified_at'], fn($c) => Schema::hasColumn('users', $c));
            if ($cols) {
                $table->dropColumn($cols);
            }
        });
    }
};
